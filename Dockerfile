FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 AI_AGENTS=/opt/ai-agents
# The agents come from their own project, always this exact version
ADD https://github.com/A1ns2/ai-agents.git#2c783768ce233a7107735f6e816b3c17d0c8f0c9 /opt/ai-agents
RUN pip install --no-cache-dir -r /opt/ai-agents/requirements.txt
WORKDIR /srv
COPY office office
RUN mkdir /notes && chown nobody /notes

# Run without administrator rights
USER nobody
EXPOSE 8200
CMD ["uvicorn", "office.server:app", "--host", "0.0.0.0", "--port", "8200"]
