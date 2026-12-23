import { STACK_PROBLEMS } from "./problems";
import type { StackCopy } from "./types";

const GROUP = "Python";

export const PYTHON_STACKS: StackCopy[] = [
  {
    slug: "django",
    name: "Django",
    group: GROUP,
    title: "Run Django, Celery and Postgres locally, in one click",
    metaTitle: "Run Django and Celery Locally in One Click",
    description:
      "Add a Django folder and lpm writes runserver, the Celery worker and docker compose as services, run through uv, Poetry, Pipenv or your .venv.",
    intro:
      "lpm finds `manage.py`, runs it through the environment the folder uses, and spots the Celery app next to your settings. The database from `compose.yml` comes along, so one Start brings up the whole app.",
    reads: [
      "`manage.py`, which makes a `web` service on Django's port, 8000.",
      "`uv.lock`, so commands run through `uv run`. A `.venv` or `venv` folder, `poetry.lock` or a `Pipfile` work the same way.",
      "`DJANGO_SETTINGS_MODULE` in `manage.py` and the `celery.py` beside those settings, plus `celery` in your dependencies, for the `worker`. cookiecutter-django's `config/celery_app.py` is found too.",
      "`compose.yml`, which becomes a `compose` service running `docker compose up`.",
    ],
    copies:
      "Change the command to `uv run python manage.py runserver $PORT` and turn on Give each copy its own ports. Copies share the Postgres and Redis containers.",
    actions: `actions:
  migrate: uv run python manage.py migrate
  test: uv run python manage.py test
  shell:
    cmd: uv run python manage.py shell
    type: terminal`,
    keywords: ["run django locally", "django celery local development", "django runserver uv", "django docker compose postgres"],
  },
  {
    slug: "fastapi",
    name: "FastAPI",
    group: GROUP,
    title: "Run a FastAPI app locally with uvicorn --reload",
    metaTitle: "Run FastAPI Locally: uvicorn --reload in One Click",
    description:
      "lpm finds your FastAPI app module and writes uvicorn --reload as a service on port 8000, run through uv, Poetry, Pipenv or your .venv.",
    intro:
      "lpm sees `fastapi` in your dependencies, finds the module that holds the app, and writes the `uvicorn` command you would have typed, through `uv run` so nothing needs activating first.",
    reads: [
      "`fastapi` in `pyproject.toml` (or `requirements.txt` or a `Pipfile`).",
      "The app module: `main.py`, `app.py`, `app/main.py` or `src/main.py`. Here it's `app.main:app`.",
      "`uv.lock`, so the command runs through `uv run`.",
    ],
    copies:
      "Add `--port $PORT` to the command and turn on Give each copy its own ports.",
    actions: `actions:
  test: uv run pytest
  migrate: uv run alembic upgrade head`,
    keywords: ["run fastapi locally", "uvicorn reload", "fastapi uv", "fastapi local development"],
    problems: STACK_PROBLEMS.fastapi,
  },
  {
    slug: "flask",
    name: "Flask",
    group: GROUP,
    title: "Run a Flask app locally in debug mode",
    metaTitle: "Run Flask Locally: flask run --debug in One Click",
    description:
      "lpm writes flask run --debug as a service on port 5000, run through Poetry, uv, Pipenv or your .venv, so it reloads as you edit.",
    intro:
      "With `flask` in your dependencies and an `app.py`, lpm writes `flask run --debug` through Poetry, so the server reloads on every save and its errors land in a tab you can read.",
    reads: [
      "`flask` in `pyproject.toml`, `requirements.txt` or a `Pipfile`.",
      "An entry file: `app.py` or `wsgi.py`.",
      "`poetry.lock`, so the command runs through `poetry run`.",
    ],
    copies:
      "Add `--port $PORT` to the command and turn on Give each copy its own ports.",
    actions: `actions:
  test: poetry run pytest
  shell:
    cmd: poetry run flask shell
    type: terminal`,
    keywords: ["run flask locally", "flask run debug", "flask poetry", "flask local development"],
  },
  {
    slug: "streamlit",
    name: "Streamlit",
    group: GROUP,
    title: "Run a Streamlit app locally with one click",
    metaTitle: "Run Streamlit Locally in One Click",
    description:
      "lpm finds your Streamlit script and writes streamlit run as a service on port 8501. Gradio apps are found the same way, on port 7860.",
    intro:
      "lpm sees `streamlit` in `requirements.txt`, finds the script, and writes `streamlit run` on port 8501. A Gradio app gets `python app.py` on 7860 the same way.",
    reads: [
      "`streamlit` in `requirements.txt` (or `pyproject.toml` or a `Pipfile`).",
      "The script: `streamlit_app.py`, `app.py` or `main.py`.",
      "No lockfile or `.venv` here, so the command runs as is.",
    ],
    copies:
      "Add `--server.port $PORT` to the command and turn on Give each copy its own ports.",
    actions: `actions:
  install: pip install -r requirements.txt`,
    keywords: ["run streamlit locally", "streamlit run", "streamlit port 8501", "gradio local"],
  },
];
