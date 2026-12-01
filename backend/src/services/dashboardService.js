import {
  findDashboardSummary,
  findPublishedCountsByTeamAndDocumentType,
  findRecentPublishedArchives,
} from "../repositories/dashboardRepository.js";

export async function getDashboardData(userTeamId) {
  const [summary, typeRows, recentArchives] = await Promise.all([
    findDashboardSummary(userTeamId),
    findPublishedCountsByTeamAndDocumentType(),
    findRecentPublishedArchives(),
  ]);

  const teamMap = new Map();
  for (const row of typeRows) {
    if (!teamMap.has(row.team_id)) {
      teamMap.set(row.team_id, {
        team_id: row.team_id,
        team_name: row.team_name,
        total_count: 0,
        document_types: [],
      });
    }

    const team = teamMap.get(row.team_id);
    const archiveCount = row.archive_count;
    team.total_count += archiveCount;

    if (row.document_type_id !== null) {
      team.document_types.push({
        document_type_id: row.document_type_id,
        document_type_name: row.document_type_name,
        archive_count: archiveCount,
      });
    }
  }

  return {
    summary: {
      own_team_count: summary.own_team_count,
      other_teams_count: summary.other_teams_count,
      total_count: summary.total_count,
    },
    teams: [...teamMap.values()],
    recent_archives: recentArchives,
  };
}
