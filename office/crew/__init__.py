"""The agents that only work in this office. They use the engine of AI Agents, so the same rules hold:
every finding needs an exact quote, and no tool can change, send or open anything.

To add one: write a file like the others, and put it in this list.
"""

from office.crew import contract, data, jobs, setup

CREW = {module.AGENT.slug: module.AGENT for module in (data, contract, setup, jobs)}
