import {
  findAllTeams,
  findDocumentTypes,
} from "../repositories/teamRepository.js";

export async function getAllTeams() {
  return findAllTeams();
}

export async function getDocumentTypesForTeam(teamId) {
  return findDocumentTypes(teamId);
}
