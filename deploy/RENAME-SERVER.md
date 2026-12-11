# Move the server to the Manasites names

`deploy/rename-server-to-manasites.sh` moves the server (179.197.243.215, Ubuntu 24.04) from the old
ThemeBot/Vibeport names to the Manasites names. It runs once, as root, on the server. It does a dry
run unless you add `--apply`.

## What changes

| Part | Old name | New name |
|---|---|---|
| Web app service and system user | `vibeport-app` | `manasites-app` |
| Web app code, settings, data | `/opt/vibeport-app`, `/etc/vibeport-app`, `/var/lib/vibeport-app` | `/opt/manasites-app`, `/etc/manasites-app`, `/var/lib/manasites-app` |
| Landing page files | `/opt/vibeport-site` | `/opt/manasites-site` |
| PostgreSQL database and role | `vibeport` / `vibeport` | `manasites` / `manasites` (same password) |
| Cloud service | `themebot-cloud` | `manasites-cloud` |
| Cloud system user | `themebot` | `manasites-cloud` |
| Cloud code, settings, data, backups | `/opt`, `/etc`, `/var/lib`, `/var/backups`, `/usr/local/lib` + `/themebot-cloud` | the same folders + `/manasites-cloud` |
| Cloud backup tool, service, timer, cron | `themebot-cloud-backup` | `manasites-cloud-backup` |
| Caddy env file and drop-in | `/etc/caddy/themebot.env`, `caddy.service.d/themebot.conf` | `/etc/caddy/manasites.env`, `caddy.service.d/manasites.conf` |
| Caddy site files `vibeport.caddy`, `manasites.caddy` | `root * /opt/vibeport-site/current` | `root * /opt/manasites-site/current` |
| Settings in `app.env` and `cloud.env` | `THEMEBOT_X=value` | `THEMEBOT_X=value` **and** `MANASITES_X=value` (same value) |

What stays the same:

- **Every old path still works.** Each old folder (for example `/etc/vibeport-app`) becomes a link
  to its new folder. Old build paths stored in the database (`factory_jobs.workspace_path`), the
  key scripts in `/root` and old notes keep working.
- `/etc/caddy/themebot.env` stays as a link to `manasites.env`.
- The old setting names stay in the env files next to the new ones.
- The file names `vibeport.caddy` (it serves the getvibeport.com names) and the main `Caddyfile`.
- The ports (8797 web app, 8800 Cloud), the domains, the certificates, the logs.
- Manahouse (`app.manahouse.us`) and every other project on the server. The script edits no file of
  theirs.

### Database role

The script renames the role too (`ALTER ROLE vibeport RENAME TO manasites`). The role keeps its
id, so the database owner and all grants stay correct. PostgreSQL clears an MD5 password when a
role gets a new name, so the script sets the same password again (read from `DATABASE_URL`).
`DATABASE_URL` in `app.env` then names the new role and database. The script stops before it
changes anything if `pg_hba.conf` names `vibeport`.

### System users

`usermod -l` and `groupmod -n` rename the users. The numeric user ids stay the same, so every file
owner stays correct. Their home folders move with the data folders.

## Order of work

1. **Deploy the new code first** (web app and Cloud, still with `SERVER_LAYOUT=old`). The new code
   reads the `MANASITES_*` names first and the old names as a fallback. It also hides both the old
   and the new settings folders from builds. The owner's decision (2026-12-06): the move runs together
   with the next Cloud deploy. That Cloud deploy also adds Cloud migration 10 (test-credit and
   auto-recharge tables). The migration adds tables only and runs when the Cloud starts; `deploy.sh`
   takes a backup just before. The Cloud deploy needs the owner's OK.
2. Copy the script to the server:
   `scp -i ~/.ssh/themebot_vps_ed25519 deploy/rename-server-to-manasites.sh root@179.197.243.215:/root/manasites-rename.sh`
3. On the server, run the dry run and read all of it:
   `bash /root/manasites-rename.sh`
   It prints every command, every file change (secrets hidden), the data size to copy, the free
   disk and the number of running builds. It changes nothing.
4. Pick a quiet time with no running builds. Then run:
   `bash /root/manasites-rename.sh --apply`
5. Read the health checks at the end (see below).
6. Change the two key scripts in `/root` (`set-ai-key.sh`, `set-openrouter-key.sh`) so they write
   the `MANASITES_*` name (or both names). **Why:** the app reads `MANASITES_ENGINE_API_KEY` first.
   If a script changes only `THEMEBOT_ENGINE_API_KEY`, the app keeps the old key.
7. From now on deploy with `SERVER_LAYOUT=new` (or change the default `old` to `new` in
   `deploy.sh`, `app/deploy-app.sh`, `setup-server.sh` and `app/setup-app.sh`). Back up the database
   with `pg_dump manasites` before a web-app deploy. Update the paths in `CLAUDE.md` and
   `docs/launch-setup/04-server.md`.
8. Keep the backup folder until the next normal deploy works.
9. Install the new upload receiver by hand (`deploy/app/manasites-dl-receive.sh` →
   `/usr/local/sbin/manasites-dl-receive`) **before the next desktop tag build**. Since 2026-12-06 the
   Windows installers go to `windows/` and `win/` is frozen (see `docs/DESKTOP.md`). The old receiver
   refuses `windows/`, so a tag build before this step fails its upload and changes nothing. The
   receiver reads `/etc/manasites-cloud/cloud.env`, else the old path, so it works before and after
   the move.

### Checked 2026-12-06: the new pieces of that day

- **Stripe settings in `cloud.env`** (`STRIPE_*`, put there by `deploy/push-stripe-test-env.ps1`): the
  script moves `cloud.env` with its folder and does not change these lines. The dry run hides their
  values (`*SECRET*`, `*KEY*`).
- **`deploy/push-stripe-test-env.ps1`**: `-Layout auto` (the default) writes
  `/etc/manasites-cloud/cloud.env` when it exists, else `/etc/themebot-cloud/cloud.env`, and prints
  the matching restart command. So it is right before and after the move. `-Layout new` / `old` force
  one file.
- **Cloud migration 10**: not tied to the layout. See step 1.
- **Old app setting** `MANASITES_QUOTE_AI_PER_PAGE_USD`: no longer read since 2026-12-11 (the cost
  estimate replaced it; `docs/HOSTED.md`). If it is in `app.env`, it can be left out. The `HOSTED_DEV_*` settings are for `npm run hosted:dev` only.
- **`deploy-app.sh`** (finds running builds in the right database) and the upload receiver already
  follow `SERVER_LAYOUT` / the new path first.

With `SERVER_LAYOUT=old`, the deploy scripts stop with "not installed (wrong SERVER_LAYOUT?)" after
the move. They do not deploy to the wrong place.

## What `--apply` does, step by step

| Step | What | Services |
|---|---|---|
| Checks | Layout state, users, database, `pg_hba.conf`, running builds, free disk. Stops on any problem. | running |
| 0 | Backup part 1 into `/root/rename-backup-<time>/`: `pg_dump -Fc vibeport` (checked with `pg_restore -l`), roles (`pg_dumpall --globals-only`), `config.tgz` (env files, units, Caddy env/drop-in/Caddyfile/the two site files, cron, backup tool), all of `/etc/caddy`, `/etc/cron.d`. If one part fails, the script stops. Nothing was stopped. | running |
| 1 | Stop `themebot-cloud`, `vibeport-app` and the backup timer. **Downtime starts.** Caddy keeps running. | stopped |
| 2 | Backup part 2: `data.tgz` with `/var/lib/themebot-cloud`, `/var/lib/vibeport-app`, `/opt/vibeport-site`, and `manifest.txt`. If it fails, the script starts the old services again and stops. | stopped |
| 3 | Rename the database and the role; set the same password again. | stopped |
| 4 | Move the folders (`mv`, same disk: no copy). Point each `current` link at the new path. Put a link at each old path. | stopped |
| 5 | Rename the two system users and groups. | stopped |
| 6 | `app.env`, `cloud.env`: new paths, new `DATABASE_URL`, a `MANASITES_*` copy of each old name. `/etc/caddy/manasites.env` from `themebot.env`. | stopped |
| 7 | New unit files made from the installed ones (names and paths changed), new backup tool and cron line. Start `manasites-cloud` (waits for `/v1/health`), then `manasites-app` (waits for `/api/health`), then the timer. **Downtime ends.** | running |
| 8 | Only now: disable the old units and move their files into the backup folder. | running |
| 9 | Caddy: new drop-in, new site folder in the two site files, `caddy validate` as the caddy user with `manasites.env` loaded. The script checks the exit code of the validate itself. Only then, as a separate step, `systemctl reload caddy`. If validate fails, the files go back and Caddy is not reloaded. | running |
| Report | Files in `/root`, `/etc/cron.d`, `/etc/sudoers.d`, `/usr/local/sbin` and crontabs that still name old paths (they work through the links). | running |
| Health | See below. | running |

The script never deletes a file. A file it replaces goes into the backup folder. It only removes
links, and only after it has checked that the path is a link. Every path goes through a guard: no
glob characters, no `..`, never `/` or `/root`, only inside the folders on the list.

## Downtime

The web app and the Cloud are down from step 1 to step 7. Caddy answers 502 for them during that
time. The landing page stays up.

- Without the data copy: about 1 to 2 minutes (most of it is the web app start).
- The data copy (step 2) adds the time to pack `/var/lib/vibeport-app`, mostly the build folders.
  The dry run prints the size. At about 50 MB/s, 1 GB adds about 20 seconds.
- If the build folders are large, `SKIP_BUILDS_TAR=1` leaves them out of `data.tgz`. The folders are
  moved, not changed, so the risk is small.

Installed desktop apps cannot reach the Cloud during the downtime (sign-in, new builds).

## Health checks

At the end of `--apply` (and with `--check` at any time):

- `systemctl is-active`: `manasites-app`, `manasites-cloud`, `manasites-cloud-backup.timer`, `caddy`,
  `postgresql`
- `http://127.0.0.1:8800/v1/health` and `http://127.0.0.1:8797/api/health` answer `"ok":true`
- `https://api.manasites.com/v1/health` and `https://app.manasites.com/api/health` answer `"ok":true`
- `https://manasites.com/` answers
- `https://api.getvibeport.com/v1/health` and `https://app.getvibeport.com/api/health` answer
  `"ok":true` (installed desktop apps use these names)
- `https://app.manahouse.us/` answers (a separate project on the same server)

The script ends with exit code 2 if a check fails. Then also sign in on app.manasites.com in Chrome.

## Roll back

The backup folder name is in the output, for example `/root/rename-backup-20261130-021500`.

1. Dry run: `bash /root/manasites-rename.sh --rollback /root/rename-backup-<time>`
2. Do it: `bash /root/manasites-rename.sh --rollback /root/rename-backup-<time> --apply`

The rollback stops the new services, removes the links, moves the folders back, renames the users,
puts the config files back from `config.tgz` (env files, old units, Caddy files, cron, backup
tool), moves the new-only files into the backup folder, renames the database and role back,
starts the old services, validates Caddy with `themebot.env` loaded, reloads Caddy and runs the
health checks. Then deploy with `SERVER_LAYOUT=old` again.

If the move stopped half-way, the script prints both commands: the rollback and a resume
(`RESUME=/root/rename-backup-<time> bash /root/manasites-rename.sh --apply`).

**Last resort** (a folder or the database is lost, not only renamed):

- Data: `tar -xzf /root/rename-backup-<time>/data.tgz -C /` (with the services stopped)
- Database: `runuser -u postgres -- pg_restore -C -d postgres /root/rename-backup-<time>/db-vibeport.dump`
  (after the old database is dropped or renamed out of the way)
- Roles: `/root/rename-backup-<time>/globals.sql` (holds password hashes; root only)

## Risks

- **Builds that run** are stopped and fail. The script refuses to start while builds run, unless
  `FORCE=1`.
- **Stored settings that name an old setting.** The app copies `MANASITES_*` values exactly. A
  `MANASITES_X=` line with an empty value wins over a filled `THEMEBOT_X`. The script never writes
  an empty copy of a filled value. Scripts that write only the old name (see "Order of work",
  step 6) leave a stale value.
- **Hand-made files outside the list** (scripts in `/root`, `/usr/local/sbin/manasites-dl-receive`)
  keep the old paths. They work through the links. The report step lists them. Update the receiver
  anyway (step 9), for the new Windows update folder.
- **The main Caddyfile** keeps writing `/var/log/caddy/themebot-cloud-access.log` until
  `setup-server.sh` runs again. This is not a problem.
- **The old code (before step 1 of "Order of work")** hides only the old settings folders from
  builds. With the old folders turned into links, deploy the new code first.
- **Disk space:** the backup needs about the size of the data plus 1 GB free in `/root`. The checks
  stop the script if there is not enough.

## Test of the script

`bash -n` passes. The dry run was run on a copy of the folder layout (`ROOT=<folder>`): the rename
plan, and a rollback plan from a fake new layout. System commands do not run with `ROOT` set, and
`--apply` refuses to run with `ROOT` set.
