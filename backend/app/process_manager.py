from __future__ import annotations

import asyncio
import json
import logging
import uuid
from collections import deque
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from app.config import validate_engine_binary
from app.errors import (
    EngineCrashError,
    EngineProtocolError,
    EngineTimeoutError,
    InvalidSimulationConfigError,
    InvalidSimulationStateError,
    SessionNotFoundError,
)

logger = logging.getLogger("crowdflow.process_manager")


@dataclass
class ManagedSession:
    simulation_id: str
    process: asyncio.subprocess.Process
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)
    stderr_lines: deque[str] = field(default_factory=lambda: deque(maxlen=50))
    stderr_task: asyncio.Task[None] | None = None


class EngineProcessManager:
    """
    Manages long-running native C++20 crowdflow_sim_server processes via stdin/stdout JSON Lines.
    Each simulation session owns an isolated child process guarded by a per-session asyncio.Lock.
    """

    def __init__(
        self,
        engine_binary: Path,
        command_timeout_seconds: float = 10.0,
    ) -> None:
        self._engine_binary = engine_binary
        self._command_timeout_seconds = command_timeout_seconds
        self._sessions: dict[str, ManagedSession] = {}
        self._sessions_lock = asyncio.Lock()

    @property
    def active_session_count(self) -> int:
        return len(self._sessions)

    def has_session(self, simulation_id: str) -> bool:
        return simulation_id in self._sessions

    def is_engine_available(self) -> bool:
        try:
            validate_engine_binary(self._engine_binary)
            return True
        except (FileNotFoundError, PermissionError):
            return False

    async def _drain_stderr(self, session: ManagedSession) -> None:
        assert session.process.stderr is not None
        try:
            while True:
                line = await session.process.stderr.readline()
                if not line:
                    break
                text = line.decode("utf-8", errors="replace").rstrip()
                if text:
                    session.stderr_lines.append(text)
                    logger.warning("engine[%s] stderr: %s", session.simulation_id, text)
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("Failed draining stderr for session %s", session.simulation_id)

    async def _spawn_process(self, simulation_id: str) -> ManagedSession:
        resolved_bin = validate_engine_binary(self._engine_binary)
        process = await asyncio.create_subprocess_exec(
            str(resolved_bin),
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
            # Large crowd snapshots (500-5000+ agents) exceed asyncio's 64 KiB default line limit.
            limit=16 * 1024 * 1024,
        )
        session = ManagedSession(simulation_id=simulation_id, process=process)
        session.stderr_task = asyncio.create_task(self._drain_stderr(session))
        return session

    async def start_session(self, simulation_id: str) -> None:
        async with self._sessions_lock:
            if simulation_id in self._sessions:
                raise InvalidSimulationStateError(
                    f"Simulation session '{simulation_id}' already exists"
                )
            session = await self._spawn_process(simulation_id)
            self._sessions[simulation_id] = session

    async def _terminate_session_resources(
        self,
        session: ManagedSession,
        *,
        force_kill: bool = False,
    ) -> None:
        proc = session.process
        if proc.returncode is None:
            if force_kill:
                proc.kill()
                await proc.wait()
            else:
                try:
                    if proc.stdin and not proc.stdin.is_closing():
                        proc.stdin.write(b'{"command":"shutdown"}\n')
                        await proc.stdin.drain()
                    await asyncio.wait_for(proc.wait(), timeout=1.5)
                except Exception:
                    try:
                        proc.terminate()
                        await asyncio.wait_for(proc.wait(), timeout=1.5)
                    except Exception:
                        proc.kill()
                        await proc.wait()

        if session.stderr_task is not None and not session.stderr_task.done():
            session.stderr_task.cancel()
            try:
                await session.stderr_task
            except asyncio.CancelledError:
                pass

    async def close_session(self, simulation_id: str) -> None:
        async with self._sessions_lock:
            session = self._sessions.pop(simulation_id, None)
        if session is None:
            raise SessionNotFoundError(simulation_id)
        async with session.lock:
            await self._terminate_session_resources(session)

    async def shutdown_all(self) -> None:
        async with self._sessions_lock:
            sessions = list(self._sessions.values())
            self._sessions.clear()
        for session in sessions:
            async with session.lock:
                await self._terminate_session_resources(session)

    async def send_command(
        self,
        simulation_id: str,
        command: str,
        params: dict[str, Any] | None = None,
        *,
        timeout_seconds: float | None = None,
    ) -> dict[str, Any]:
        session = self._sessions.get(simulation_id)
        if session is None:
            raise SessionNotFoundError(simulation_id)

        timeout = timeout_seconds if timeout_seconds is not None else self._command_timeout_seconds

        async with session.lock:
            return await self._exchange_line(session, command, params, timeout=timeout)

    async def run_ephemeral_command(
        self,
        command: str,
        params: dict[str, Any] | None = None,
        *,
        timeout_seconds: float | None = None,
    ) -> dict[str, Any]:
        """
        Executes a stateless read-only engine query (such as listing venue templates)
        in an isolated short-lived engine process that cleanly shuts down afterward.
        """
        timeout = timeout_seconds if timeout_seconds is not None else self._command_timeout_seconds
        session = await self._spawn_process(f"query-{uuid.uuid4().hex[:8]}")
        try:
            return await self._exchange_line(session, command, params, timeout=timeout)
        finally:
            await self._terminate_session_resources(session)

    async def _exchange_line(
        self,
        session: ManagedSession,
        command: str,
        params: dict[str, Any] | None,
        *,
        timeout: float,
    ) -> dict[str, Any]:
        proc = session.process
        if proc.returncode is not None:
            stderr_tail = " | ".join(session.stderr_lines)
            raise EngineCrashError(
                f"Engine process exited unexpectedly with code {proc.returncode}",
                details={"simulation_id": session.simulation_id, "stderr": stderr_tail},
            )

        assert proc.stdin is not None
        assert proc.stdout is not None

        request_id = uuid.uuid4().hex[:12]
        payload: dict[str, Any] = {
            "command": command,
            "request_id": request_id,
            "simulation_id": session.simulation_id,
        }
        if params is not None:
            payload["params"] = params

        raw_line = (json.dumps(payload, separators=(",", ":")) + "\n").encode("utf-8")

        try:
            proc.stdin.write(raw_line)
            await asyncio.wait_for(proc.stdin.drain(), timeout=timeout)
            resp_bytes = await asyncio.wait_for(proc.stdout.readline(), timeout=timeout)
        except asyncio.TimeoutError as exc:
            await self._terminate_session_resources(session, force_kill=True)
            raise EngineTimeoutError(
                f"Engine timed out after {timeout:.2f}s executing '{command}'",
                details={"simulation_id": session.simulation_id, "command": command},
            ) from exc
        except (BrokenPipeError, ConnectionResetError) as exc:
            stderr_tail = " | ".join(session.stderr_lines)
            raise EngineCrashError(
                f"Engine pipe closed while executing '{command}'",
                details={"simulation_id": session.simulation_id, "stderr": stderr_tail},
            ) from exc

        if not resp_bytes:
            # Give returncode a moment to populate if process just exited.
            try:
                await asyncio.wait_for(proc.wait(), timeout=0.5)
            except asyncio.TimeoutError:
                pass
            stderr_tail = " | ".join(session.stderr_lines)
            raise EngineCrashError(
                f"Engine closed stdout unexpectedly while executing '{command}'",
                details={
                    "simulation_id": session.simulation_id,
                    "returncode": proc.returncode,
                    "stderr": stderr_tail,
                },
            )

        resp_text = resp_bytes.decode("utf-8", errors="replace").strip()
        try:
            response = json.loads(resp_text)
        except json.JSONDecodeError as exc:
            raise EngineProtocolError(
                f"Malformed JSON response from engine: {exc}",
                details={"raw_response": resp_text[:500]},
            ) from exc

        if not isinstance(response, dict) or "ok" not in response:
            raise EngineProtocolError(
                "Engine response missing required 'ok' field",
                details={"raw_response": resp_text[:500]},
            )

        if not response["ok"]:
            err = response.get("error") or {}
            code = err.get("code", "ENGINE_ERROR")
            message = err.get("message", "Unknown engine error")
            if code == "INVALID_CONFIG":
                raise InvalidSimulationConfigError(message, details={"engine_code": code})
            if code == "INVALID_STATE":
                raise InvalidSimulationStateError(message, details={"engine_code": code})
            if code in {"SESSION_NOT_FOUND", "SESSION_MISMATCH"}:
                raise SessionNotFoundError(session.simulation_id)
            raise EngineProtocolError(message, details={"engine_code": code})

        return response.get("data", {})
