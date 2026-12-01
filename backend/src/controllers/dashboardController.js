import { getDashboardData } from "../services/dashboardService.js";

export async function getDashboard(request, response) {
  try {
    const data = await getDashboardData(request.user.team_id);
    return response.status(200).json({ status: "ok", data });
  } catch (error) {
    console.error("Dashboard data error:", error);
    return response.status(500).json({
      status: "error",
      message: "Ringkasan dashboard gagal diambil.",
    });
  }
}
