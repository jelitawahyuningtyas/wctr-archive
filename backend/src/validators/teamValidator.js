export function parseTeamId(value) {
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) {
    return null;
  }

  const teamId = Number(value);

  return Number.isSafeInteger(teamId) ? teamId : null;
}
