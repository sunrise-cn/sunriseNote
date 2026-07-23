"""
Tests for episode <-> notebook attribution (BE-1).

Covers the full chain:
- PodcastGenerationInput and command_args carry notebook_id across the queue boundary
- generate_podcast_command persists notebook_id on the created episode
- GET /podcasts/episodes (list + detail) exposes notebook_id, including legacy NULL
- Retrying a failed episode keeps its notebook attribution
"""

from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi.testclient import TestClient

from commands.podcast_commands import PodcastGenerationInput


@pytest.fixture
def client():
    """Create test client after environment variables have been cleared by conftest."""
    from api.main import app

    return TestClient(app)


def _make_episode_profile():
    profile = MagicMock()
    profile.name = "ep"
    profile.speaker_config = "sp"
    profile.outline_llm = "model:outline"
    profile.transcript_llm = "model:transcript"
    profile.default_briefing = "brief"
    profile.resolve_outline_config = AsyncMock(return_value=("openai", "gpt-4o", {}))
    profile.resolve_transcript_config = AsyncMock(return_value=("openai", "gpt-4o", {}))
    profile.model_dump.return_value = {"name": "ep"}
    return profile


def _make_speaker_profile():
    profile = MagicMock()
    profile.name = "sp"
    profile.voice_model = "model:voice"
    profile.resolve_tts_config = AsyncMock(return_value=("openai", "tts-1", {}))
    profile.model_dump.return_value = {"name": "sp"}
    return profile


def _make_api_episode(notebook_id="notebook:abc"):
    episode = MagicMock()
    episode.id = "episode:1"
    episode.name = "Episode 1"
    episode.episode_profile = {"name": "ep"}
    episode.speaker_profile = {"name": "sp"}
    episode.briefing = "brief"
    episode.content = "content"
    episode.audio_file = None
    episode.transcript = None
    episode.outline = None
    episode.created = None
    episode.command = "command:job1"
    episode.notebook_id = notebook_id
    episode.get_job_detail = AsyncMock(
        return_value={"status": "completed", "error_message": None}
    )
    return episode


class TestGenerationCarriesNotebookId:
    """Generation path: notebook_id must survive the queue boundary."""

    def test_input_model_accepts_notebook_id(self):
        input_data = PodcastGenerationInput(
            episode_profile="ep",
            speaker_profile="sp",
            episode_name="name",
            content="content",
            notebook_id="notebook:abc",
        )
        assert input_data.notebook_id == "notebook:abc"

    def test_input_model_notebook_id_defaults_to_none(self):
        input_data = PodcastGenerationInput(
            episode_profile="ep",
            speaker_profile="sp",
            episode_name="name",
            content="content",
        )
        assert input_data.notebook_id is None

    @pytest.mark.asyncio
    async def test_submit_job_passes_notebook_id_to_command_args(self):
        from api.podcast_service import PodcastService

        with (
            patch(
                "api.podcast_service.EpisodeProfile.get_by_name",
                new=AsyncMock(return_value=object()),
            ),
            patch(
                "api.podcast_service.SpeakerProfile.get_by_name",
                new=AsyncMock(return_value=object()),
            ),
            patch(
                "api.podcast_service.submit_command", return_value="command:job1"
            ) as mock_submit,
        ):
            job_id = await PodcastService.submit_generation_job(
                episode_profile_name="ep",
                speaker_profile_name="sp",
                episode_name="name",
                notebook_id="notebook:abc",
                content="some content",
            )

        assert job_id == "command:job1"
        app, command_name, args = mock_submit.call_args.args
        assert (app, command_name) == ("sunrise_note", "generate_podcast")
        assert args["notebook_id"] == "notebook:abc"

    @pytest.mark.asyncio
    async def test_submit_job_defaults_notebook_id_to_none(self):
        from api.podcast_service import PodcastService

        with (
            patch(
                "api.podcast_service.EpisodeProfile.get_by_name",
                new=AsyncMock(return_value=object()),
            ),
            patch(
                "api.podcast_service.SpeakerProfile.get_by_name",
                new=AsyncMock(return_value=object()),
            ),
            patch(
                "api.podcast_service.submit_command", return_value="command:job1"
            ) as mock_submit,
        ):
            await PodcastService.submit_generation_job(
                episode_profile_name="ep",
                speaker_profile_name="sp",
                episode_name="name",
                content="some content",
            )

        assert mock_submit.call_args.args[2]["notebook_id"] is None

    @pytest.mark.asyncio
    async def test_command_persists_notebook_id_on_episode(self, tmp_path):
        from commands.podcast_commands import generate_podcast_command

        input_data = PodcastGenerationInput(
            episode_profile="ep",
            speaker_profile="sp",
            episode_name="name",
            content="content",
            notebook_id="notebook:abc",
        )

        with (
            patch(
                "commands.podcast_commands.EpisodeProfile.get_by_name",
                new=AsyncMock(return_value=_make_episode_profile()),
            ),
            patch(
                "commands.podcast_commands.SpeakerProfile.get_by_name",
                new=AsyncMock(return_value=_make_speaker_profile()),
            ),
            patch(
                "commands.podcast_commands.repo_query",
                new=AsyncMock(return_value=[]),
            ),
            patch("commands.podcast_commands.PodcastEpisode") as mock_episode_cls,
            patch("commands.podcast_commands.configure"),
            patch(
                "commands.podcast_commands.build_episode_output_dir",
                return_value=("dir", tmp_path / "ep"),
            ),
            patch(
                "commands.podcast_commands.create_podcast",
                new=AsyncMock(
                    return_value={
                        "final_output_file_path": "/tmp/audio.mp3",
                        "transcript": {"segments": []},
                        "outline": {"title": "t"},
                    }
                ),
            ),
        ):
            mock_episode = mock_episode_cls.return_value
            mock_episode.save = AsyncMock()

            output = await generate_podcast_command(input_data)

        assert output.success is True
        assert mock_episode_cls.call_args.kwargs["notebook_id"] == "notebook:abc"
        assert mock_episode.save.await_count == 2


class TestEpisodeResponsesExposeNotebookId:
    """List and detail responses must include notebook_id (NULL for legacy rows)."""

    def test_list_episodes_includes_notebook_id(self, client):
        with patch(
            "api.routers.podcasts.PodcastService.list_episodes",
            new=AsyncMock(return_value=[_make_api_episode()]),
        ):
            response = client.get("/api/podcasts/episodes")

        assert response.status_code == 200
        data = response.json()
        assert len(data) == 1
        assert data[0]["notebook_id"] == "notebook:abc"

    def test_list_episodes_legacy_null_notebook_id(self, client):
        with patch(
            "api.routers.podcasts.PodcastService.list_episodes",
            new=AsyncMock(return_value=[_make_api_episode(notebook_id=None)]),
        ):
            response = client.get("/api/podcasts/episodes")

        assert response.status_code == 200
        assert response.json()[0]["notebook_id"] is None

    def test_get_episode_includes_notebook_id(self, client):
        with patch(
            "api.routers.podcasts.PodcastService.get_episode",
            new=AsyncMock(return_value=_make_api_episode()),
        ):
            response = client.get("/api/podcasts/episodes/episode:1")

        assert response.status_code == 200
        assert response.json()["notebook_id"] == "notebook:abc"


class TestRetryKeepsNotebookId:
    def test_retry_resubmits_with_notebook_id(self, client):
        episode = _make_api_episode()
        episode.get_job_detail = AsyncMock(
            return_value={"status": "failed", "error_message": "boom"}
        )
        episode.delete = AsyncMock()

        with (
            patch(
                "api.routers.podcasts.PodcastService.get_episode",
                new=AsyncMock(return_value=episode),
            ),
            patch(
                "api.routers.podcasts.PodcastService.submit_generation_job",
                new=AsyncMock(return_value="command:job2"),
            ) as mock_submit,
        ):
            response = client.post("/api/podcasts/episodes/episode:1/retry")

        assert response.status_code == 200
        assert mock_submit.call_args.kwargs["notebook_id"] == "notebook:abc"
