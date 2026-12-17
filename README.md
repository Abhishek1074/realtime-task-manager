# TaskFlow - Real-Time Collaborative Task Manager

Kanban style task manager where a team can work on the same board at the same time. Tasks created, edited or dragged by one person show up instantly for everyone else on the board (Socket.io).

**Stack:** React (Vite), Node.js, Express, MongoDB (Mongoose), Socket.io, JWT

## Features

- Sign up / log in with JWT auth (passwords hashed with bcrypt)
- Projects with role based access control
  - **owner** - manage members and roles, delete project
  - **editor** - create, edit, move and delete tasks
  - **viewer** - read only
- Drag and drop board (To do / In progress / Review / Done) using `@hello-pangea/dnd`
- Real-time sync of tasks, member changes and ordering across all open tabs
- Online presence - see who else is on the board right now
- Task priority, assignee, due date (overdue ones get highlighted)
- Search + "my tasks" filter
- Removed members get kicked out of the board live

## How the realtime part works

- REST is used for every write (create / update / move / delete). After the DB write the server emits an event to a socket.io room for that project (`project:<id>`).
- The socket connection is authenticated with the same JWT in the handshake, and `project:join` checks membership before joining the room, so you can't listen to a project you're not part of.
- Drag and drop updates the UI optimistically, then calls `PUT /projects/:id/tasks/move`. The server renumbers the `order` field for the affected columns with a single `bulkWrite` and broadcasts `tasks:reordered`. If the request fails the UI rolls back.
- Presence is tracked in memory per project (user -> set of socket ids) so multiple tabs from the same user count once.

## Running locally

Need Node 20+. MongoDB is optional - if `MONGO_URI` is empty the server starts a local mongod using `mongodb-memory-server` and keeps the data in `server/.mongo-data`, so it works without installing anything. For a hosted db, paste a MongoDB Atlas connection string in `.env`.

```bash
# backend
cd server
cp .env.example .env
npm install
npm run dev        # :5000 (first run downloads the mongod binary, takes a minute)

# frontend (another terminal)
cd client
npm install
npm run dev        # :5173
```

To try the realtime stuff, open the app in a normal and an incognito window, sign up with two accounts and add the second one to a project from the Members panel.

## API

| Method | Route | Role |
|---|---|---|
| POST | `/api/auth/register` | - |
| POST | `/api/auth/login` | - |
| GET | `/api/auth/me` | logged in |
| GET | `/api/projects` | logged in |
| POST | `/api/projects` | logged in |
| GET | `/api/projects/:id` | viewer |
| PATCH / DELETE | `/api/projects/:id` | owner |
| POST | `/api/projects/:id/members` | owner |
| PATCH | `/api/projects/:id/members/:userId` | owner |
| DELETE | `/api/projects/:id/members/:userId` | owner (or yourself to leave) |
| GET | `/api/projects/:id/tasks` | viewer |
| POST | `/api/projects/:id/tasks` | editor |
| PUT | `/api/projects/:id/tasks/move` | editor |
| PATCH / DELETE | `/api/tasks/:id` | editor |

### Socket events

| Event | Direction | Payload |
|---|---|---|
| `project:join` / `project:leave` | client -> server | projectId |
| `task:created`, `task:updated` | server -> client | task |
| `task:deleted` | server -> client | `{ id }` |
| `tasks:reordered` | server -> client | all tasks of the project |
| `members:updated` | server -> client | members |
| `presence` | server -> client | online users |
| `project:removed`, `project:deleted` | server -> client | `{ projectId }` |

## Folder structure

```
server/src
  index.js          express + http server
  db.js             mongoose connection (atlas or local)
  models/           User, Project, Task
  middleware/       requireAuth, requireProjectRole, validate (zod)
  routes/           auth, projects, tasks
  socket/           socket.io auth, rooms, presence
client/src
  api/              fetch wrapper + socket client
  context/          AuthContext
  pages/            AuthPage, Dashboard, Board
  components/       TaskCard, TaskModal, MembersPanel, Navbar, Avatar
```

## TODO
- [ ] comments on tasks
- [ ] activity log per project
- [ ] email invites for people who don't have an account yet
