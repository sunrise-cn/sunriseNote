# Database - PostgreSQL Configuration

Sunrise Note uses PostgreSQL with the pgvector extension for its relational and vector database needs.

---

## Default Configuration

Sunrise Note should work out of the box with PostgreSQL as long as the environment variables are correctly setup.


### DB running in the same docker compose as Sunrise Note (recommended)

The example below is for when you are running PostgreSQL as a separate docker container, which is the method described [here](../1-INSTALLATION/docker-compose.md) (and our recommended method).

```env
POSTGRES_URL="postgresql://postgres:5432/sunrise_note"
POSTGRES_USER="postgres"
POSTGRES_PASSWORD="postgres"
POSTGRES_DB="sunrise_note"
```

### DB running in the host machine and Sunrise Note running in Docker

If Sunrise Note is running in docker and PostgreSQL is on your host machine, you need to point to it.

```env
POSTGRES_URL="postgresql://your-machine-ip:5432/sunrise_note" # or host.docker.internal
POSTGRES_USER="postgres"
POSTGRES_PASSWORD="postgres"
POSTGRES_DB="sunrise_note"
```

### Sunrise Note and PostgreSQL are running on the same machine

If you are running both services locally (development only):

```env
POSTGRES_URL="postgresql://localhost:5432/sunrise_note"
POSTGRES_USER="postgres"
POSTGRES_PASSWORD="postgres"
POSTGRES_DB="sunrise_note"
```

## Multiple databases

You can have multiple databases in one PostgreSQL instance. So, if you want to setup multiple Sunrise Note deployments for different users, you don't need to deploy multiple database servers — just use a separate `POSTGRES_DB` for each deployment.
