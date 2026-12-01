import pool from "../config/database.js";

export async function findTeamById(teamId) {
  const teamResult = await pool.query(
    "SELECT team_id, team_name FROM team WHERE team_id = $1",
    [teamId]
  );

  return teamResult.rows[0] ?? null;
}

export async function findUserByUsernameOrEmail(username, email) {
  const userResult = await pool.query(
    `SELECT user_id
       FROM users
      WHERE user_name = $1 OR email = $2
      LIMIT 1`,
    [username, email]
  );

  return userResult.rows[0] ?? null;
}

export async function findUserForLogin(username, teamId) {
  const userResult = await pool.query(
    `SELECT users.user_id,
            users.user_name,
            users.email,
            users.team_id,
            users.password_hash,
            team.team_name
       FROM users
       JOIN team ON team.team_id = users.team_id
      WHERE users.user_name = $1 AND users.team_id = $2
      LIMIT 1`,
    [username, teamId]
  );

  return userResult.rows[0] ?? null;
}

export async function createUser({ teamId, username, email, passwordHash }) {
  const userResult = await pool.query(
    `INSERT INTO users (team_id, user_name, email, password_hash)
     VALUES ($1, $2, $3, $4)
     RETURNING user_id, user_name, email, team_id`,
    [teamId, username, email, passwordHash]
  );

  return userResult.rows[0];
}
