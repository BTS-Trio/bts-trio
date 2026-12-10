FROM node:24-bookworm-slim AS frontend
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html vite.config.js ./
COPY public ./public
COPY src ./src
RUN npm run build

FROM python:3.12-slim-bookworm
WORKDIR /app
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 BTS_TRIO_REQUIRE_PREVIEW_PASSWORD=1
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY server ./server
COPY data/team/tae_standard_20261203.json ./data/team/tae_standard_20261203.json
COPY data/team/tae_website_20261204.json ./data/team/tae_website_20261204.json
COPY data/team/tae_chart_award_evidence.json ./data/team/tae_chart_award_evidence.json
COPY experiments/heum_agent/*.py ./experiments/heum_agent/
COPY public/heum-ai.html public/heum-research.html public/research-published.html ./public/
COPY --from=frontend /app/dist ./dist
USER 10001
EXPOSE 10000
CMD ["sh", "-c", "exec python -m uvicorn server.main:app --host 0.0.0.0 --port ${PORT:-10000}"]
