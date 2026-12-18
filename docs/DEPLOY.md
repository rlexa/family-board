# Deploying to the NAS

The image is built on the dev machine and shipped to the NAS as a tar via
File Station. On the NAS, Container Manager imports the tar and runs it as a
project — no SSH, no registry, no scheduled tasks. (Container Manager has no
Dockerfile build feature, and the frontend build stage would spike past 1 GB
of RAM anyway.)

## Build (dev machine)

Run the top-level script — it builds the image and writes the tar into the
gitignored `deploy/` folder:

```powershell
.\deploy.ps1
```

(Equivalent manual steps: `docker build -t family-calendar-family-board:latest -f backend/Dockerfile .` then
`docker save -o deploy/family-board.tar family-calendar-family-board:latest`.)

## Ship to the NAS

In File Station, upload `deploy/family-board.tar` to `docker/family-board/`.

## First run (Container Manager, all GUI)

1. **Image** tab → Action → **Import** → Add from file → pick
   `/volume1/docker/family-board/family-board.tar` (on the NAS). Import via
   the *Image* tab — importing through the *Container* tab fails with
   "No command specified".
2. **Project** tab → **Create**:
   - Name: `family-board`, Path: `/volume1/docker/family-board`
   - Source — paste (absolute paths, so no `.env` is needed):

   ```yaml
   services:
     family-board:
       image: family-calendar-family-board:latest
       container_name: family-board
       ports:
         - "8080:8080"          # change the host side if 8080 is taken
       environment:
         PORT: "8080"
         DB_PATH: /data/family-board.db
         PHOTO_DIR: /photos
         STATIC_DIR: /app/static
         NODE_OPTIONS: "--max-old-space-size=256"
       volumes:
         - ./data:/data
         - /volume1/photos/carousel:/photos:ro   # your photo folder
       mem_limit: 300m
       restart: unless-stopped
   ```

3. Finish the wizard, start the project. The app answers at
   `http://<nas>:8080`. The `data/` folder (SQLite) is created inside the
   project directory and survives restarts.

## Updates (all GUI)

1. Run `.\deploy.ps1` on the dev machine; overwrite `family-board.tar`
   via File Station.
2. Container Manager → Image → Action → **Import** — same tar; it replaces
   the `family-calendar-family-board:latest` tag.
3. Project → `family-board` → Details → **YAML Configurations** → deploy.
   Compose detects the new image and recreates the container; the SQLite DB
   and photos survive in the mounted volumes.

## Resource guardrails

- `NODE_OPTIONS: --max-old-space-size=256` — caps the V8 heap so Node never
  grabs a large one on a small machine.
- `mem_limit: 300m` — legacy key, honored by plain Compose and Container
  Manager (`deploy.resources` is Swarm-only syntax and ignored otherwise).
