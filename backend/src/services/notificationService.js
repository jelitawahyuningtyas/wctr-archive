import {
  findNotificationsForUser,
  markNotificationReadForUser,
} from "../repositories/notificationRepository.js";

export function getNotificationsForUser(userId) {
  return findNotificationsForUser(userId);
}

export function markNotificationAsRead(notificationId, userId) {
  return markNotificationReadForUser(notificationId, userId);
}
