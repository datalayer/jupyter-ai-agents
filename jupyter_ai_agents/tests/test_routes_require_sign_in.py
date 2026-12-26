# Copyright (c) 2025-2026 Datalayer, Inc.
# Distributed under the terms of the Modified BSD License.

"""Every route the jupyter-ai-agents server extension serves asks for a signed-in user.

`/agent_runtimes/chat` once answered anybody who reached the server: it runs
the chat agent, with the server's MCP tools, on the server's model keys. Each
method of each handler the extension registers is `@authenticated`, and an
anonymous POST to the chat is refused (403) before anything runs.
"""

from __future__ import annotations

import inspect
from types import SimpleNamespace
from typing import Any

import pytest
from tornado.web import HTTPError

from jupyter_ai_agents.extension import JupyterAIAgentsExtensionApp as AgentRuntimesExtensionApp
from jupyter_ai_agents.handlers import chat_handler

METHODS = ("get", "head", "post", "put", "patch", "delete")


def _routes() -> list[tuple[str, Any]]:
    """The routes the extension registers, as `initialize_handlers` lists them."""
    app: Any = SimpleNamespace(
        name=AgentRuntimesExtensionApp.name,
        handlers=[],
        settings={"agent_runtimes_jinja2_env": None},
        log=SimpleNamespace(info=lambda *_a, **_k: None),
    )
    AgentRuntimesExtensionApp.initialize_handlers(app)
    return [(str(route[0]), route[1]) for route in app.handlers]


def test_every_method_of_every_route_asks_for_a_signed_in_user() -> None:
    open_methods = []
    for path, handler in _routes():
        for method in METHODS:
            defined = handler.__dict__.get(method)
            if defined is None:
                # Inherited from a handler of jupyter_server's own.
                for base in handler.__mro__[1:]:
                    if (
                        base.__module__.startswith("jupyter_ai_agents")
                        and method in base.__dict__
                    ):
                        defined = base.__dict__[method]
                        break
            if defined is None:
                continue
            source = inspect.getsource(defined)
            if (
                "@authenticated" not in source
                and "@tornado.web.authenticated" not in source
            ):
                open_methods.append(f"{method.upper()} {path} ({handler.__name__})")
    assert open_methods == []


@pytest.mark.asyncio
async def test_an_anonymous_chat_post_is_refused_before_anything_runs(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    ran: list[str] = []

    def mcp_server(*_: Any) -> None:
        ran.append("mcp")

    monkeypatch.setattr(chat_handler, "create_mcp_server", mcp_server)
    handler: Any = SimpleNamespace(
        current_user=None,
        settings={"chat_agent": object()},
        request=SimpleNamespace(method="POST", path="/agent_runtimes/chat"),
    )
    with pytest.raises(HTTPError) as refused:
        await chat_handler.VercelAIChatHandler.post(handler)
    assert refused.value.status_code == 403
    assert ran == []


def test_the_extension_leaves_the_servers_xsrf_check_on() -> None:
    # An extension's settings are the whole server's: turning the check off
    # let another site post as a person signed in with a cookie.
    source = inspect.getsource(AgentRuntimesExtensionApp)
    assert "disable_check_xsrf" not in source
