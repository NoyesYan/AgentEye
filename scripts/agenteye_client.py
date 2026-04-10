"""
AgentEye Python SDK
~~~~~~~~~~~~~~~~~~~

Minimal Python client for sending state updates to a running AgentEye instance.

Usage example (in your AI agent / CLI tool):

    from scripts.agenteye_client import AgentEyeClient

    eye = AgentEyeClient()          # connects to ws://127.0.0.1:29999
    eye.generating("正在生成代码…")
    # … do work …
    eye.building("构建中…", progress=50)
    # … build …
    eye.idle()

Install dependency:  pip install websocket-client
"""

from __future__ import annotations

import json
import threading
from typing import Optional


class AgentEyeClient:
    """Thread-safe WebSocket client for AgentEye."""

    def __init__(self, host: str = "127.0.0.1", port: int = 29999) -> None:
        self._url = f"ws://{host}:{port}"
        self._ws = None
        self._lock = threading.Lock()
        self._connect()

    # ------------------------------------------------------------------
    # Connection management
    # ------------------------------------------------------------------

    def _connect(self) -> None:
        try:
            import websocket  # type: ignore
        except ImportError as exc:
            raise ImportError(
                "websocket-client is required: pip install websocket-client"
            ) from exc

        with self._lock:
            ws = websocket.WebSocket()
            try:
                ws.connect(self._url, timeout=3)
                self._ws = ws
            except Exception as exc:
                self._ws = None
                # Don't raise – AgentEye is optional, agent should still run
                print(f"[AgentEyeClient] Could not connect to {self._url}: {exc}")

    def _send(self, payload: dict) -> None:
        with self._lock:
            if self._ws is None:
                return
            try:
                self._ws.send(json.dumps(payload, ensure_ascii=False))
            except Exception as exc:
                print(f"[AgentEyeClient] Send error: {exc}")
                self._ws = None  # Mark as disconnected

    def close(self) -> None:
        """Close the WebSocket connection."""
        with self._lock:
            if self._ws:
                try:
                    self._ws.close()
                except Exception:
                    pass
                self._ws = None

    def __enter__(self) -> "AgentEyeClient":
        return self

    def __exit__(self, *_) -> None:
        self.close()

    # ------------------------------------------------------------------
    # State helpers
    # ------------------------------------------------------------------

    def send_state(
        self,
        state: str,
        message: str = "",
        detail: str = "",
        progress: Optional[int] = None,
    ) -> None:
        payload: dict = {"state": state}
        if message:
            payload["message"] = message
        if detail:
            payload["detail"] = detail
        if progress is not None:
            payload["progress"] = int(max(0, min(100, progress)))
        self._send(payload)

    def idle(self, message: str = "待机中") -> None:
        """Switch indicator to idle state."""
        self.send_state("idle", message)

    def generating(self, message: str = "代码生成中…", progress: Optional[int] = None) -> None:
        """Switch indicator to code-generating state."""
        self.send_state("generating", message, progress=progress)

    def building(self, message: str = "构建执行中…", progress: Optional[int] = None) -> None:
        """Switch indicator to building state."""
        self.send_state("building", message, progress=progress)

    def error(self, message: str = "⚠ 发生错误", detail: str = "") -> None:
        """Switch indicator to error state."""
        self.send_state("error", message, detail=detail)

    def waiting(self, message: str = "⏳ 等待人工确认", detail: str = "") -> None:
        """Switch indicator to waiting-for-confirmation state."""
        self.send_state("waiting", message, detail=detail)
