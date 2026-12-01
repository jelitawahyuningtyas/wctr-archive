import { getNotificationsForUser, markNotificationAsRead } from "../services/notificationService.js";
import { parseDocumentId } from "../validators/documentValidator.js";

export async function getNotifications(request, response) {
  try {
    const notifications = await getNotificationsForUser(request.user.user_id);
    return response.status(200).json({ status: "ok", data: notifications });
  } catch (error) {
    console.error("Fetch notifications error:", error);
    return response.status(500).json({ status: "error", message: "Notifikasi gagal diambil." });
  }
}

export async function markNotificationRead(request, response) {
  const notificationId = parseDocumentId(request.params.notificationId);
  if (notificationId === null) {
    return response.status(400).json({ status: "error", message: "ID notifikasi tidak valid." });
  }
  try {
    const notification = await markNotificationAsRead(notificationId, request.user.user_id);
    if (!notification) {
      return response.status(404).json({ status: "error", message: "Notifikasi tidak ditemukan." });
    }
    return response.status(200).json({ status: "ok", data: notification });
  } catch (error) {
    console.error("Update notification error:", error);
    return response.status(500).json({ status: "error", message: "Notifikasi gagal diperbarui." });
  }
}
