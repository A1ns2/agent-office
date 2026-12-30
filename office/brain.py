"""How the agents reach the AI model when they talk. The desks use the same model, with the temperature at zero."""

import time

import httpx
from agents.engine import Chat, ModelProblem
from agents.model import OLLAMA_URL, request_body

WAIT = 4  # seconds, when the model just stumbled


def lively(messages: list[dict], tools: list[dict] | None = None, form: dict | None = None) -> dict:
    """For a conversation: a bit of freedom in the choice of words, so nine people do not sound like one."""
    body = request_body(messages, tools, form)
    body["options"] |= {"temperature": 0.6, "top_p": 0.9, "num_predict": 900}
    body["keep_alive"] = "20m"
    try:
        response = httpx.post(f"{OLLAMA_URL}/api/chat", json=body, timeout=300)
        response.raise_for_status()
        return response.json()["message"]
    except httpx.TransportError:
        raise ModelProblem("Ollama does not answer. Start Ollama and try again.") from None
    except (httpx.HTTPError, ValueError, KeyError, TypeError):
        raise ModelProblem("Ollama gave an error. Look at the Ollama log for details.") from None


def patient(chat: Chat, wait: float = WAIT) -> Chat:
    """Tries again when the model stumbles once. That happens when it was just loaded, or when the graphics card is full for a moment."""

    def ask(messages, tools=None, form=None):
        for pause in (wait, wait * 2):
            try:
                return chat(messages, tools=tools, form=form)
            except ModelProblem as problem:
                if "not installed" in str(problem):
                    raise
                time.sleep(pause)
        return chat(messages, tools=tools, form=form)

    return ask
