import { useEffect, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import {
  Archive,
  Bell,
  Building2,
  ChevronDown,
  CircleUserRound,
  Command,
  FilePenLine,
} from "lucide-react";
import { fetchNotifications, markNotificationRead } from "../../services/api";

const menuItems = [
  { label: "Beranda", path: "/home", icon: Command, end: true },
  { label: "Arsip Perusahaan", path: "/arsip-perusahaan", icon: Building2 },
  { label: "Arsip Saya", path: "/arsip-saya", icon: Archive },
  { label: "Draft Saya", path: "/draft-saya", icon: FilePenLine },
];

const TopBar = ({
  user,
  onLogout,
}) => {
  const navigate = useNavigate();

  const [openMenu, setOpenMenu] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [logoutError, setLogoutError] = useState("");
  const [notificationError, setNotificationError] = useState("");
  const [isLoadingNotifications, setIsLoadingNotifications] = useState(true);

  useEffect(() => {
    let active = true;
    fetchNotifications()
      .then((items) => { if (active) setNotifications(items); })
      .catch((error) => { if (active) setNotificationError(error.message); })
      .finally(() => { if (active) setIsLoadingNotifications(false); });
    return () => { active = false; };
  }, []);

  const refreshNotifications = () => {
    setIsLoadingNotifications(true);
    fetchNotifications()
      .then((items) => setNotifications(items))
      .catch((error) => setNotificationError(error.message))
      .finally(() => setIsLoadingNotifications(false));
  };

  const hasUnreadNotification = notifications.some(
    (notification) => !notification.isRead
  );

  const toggleMenu = (menuName) => {
    const willOpen = openMenu !== menuName;

    setOpenMenu(willOpen ? menuName : null);

    if (menuName === "notifications" && willOpen) {
      setNotificationError("");
      refreshNotifications();
    }
  };

  const handleNotificationClick = async (notification) => {
    try {
      if (!notification.isRead) await markNotificationRead(notification.id);
      setNotifications((items) => items.map((item) => item.id === notification.id ? { ...item, isRead: true } : item));
      setNotificationError("");
    } catch (error) {
      setNotificationError(error.message);
      return;
    }
    setOpenMenu(null);
    navigate(`/arsip-perusahaan/${notification.documentId}`);
  };

  const handleLogout = async () => {
    setOpenMenu(null);
    setLogoutError("");
    try {
      await onLogout?.();
    } catch (error) {
      setLogoutError(error.message || "Logout gagal. Coba lagi.");
      setOpenMenu("profile");
    }
  };

  return (
    <header className="w-full bg-emerald text-baby-green">
      <div className="mx-auto grid min-h-16 max-w-7xl grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 px-4 py-2 sm:px-6 md:grid-cols-[auto_1fr_auto] md:gap-x-10 lg:gap-x-10 lg:px-8">
        {/* LEFT SECTION: logo WCTR Archive */}
        <Link
          to="/home"
          className="flex shrink-0 flex-col items-center leading-tight"
          aria-label="WCTR Archive"
        >
          <span className="text-lg font-bold">WCTR</span>
          <span className="text-lg">Archive</span>
        </Link>

        {/* CENTER SECTION: menu navigasi */}
        <nav className="order-3 col-span-2 grid w-full grid-cols-2 gap-1 md:order-none md:col-span-1 md:flex md:w-auto md:items-center md:justify-center md:gap-3 md:overflow-x-auto md:whitespace-nowrap lg:gap-5">
          {menuItems.map(({ label, path, icon: Icon, end }) => (
            <NavLink
              key={path}
              to={path}
              end={end}
              className={({ isActive }) =>
                `inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs transition-colors hover:bg-white/10 md:min-h-0 md:w-auto md:shrink-0 md:text-sm ${
                  isActive ? "bg-white/10" : ""
                }`
              }
            >
              <Icon size={21} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        {/* RIGHT SECTION: notifikasi dan profil */}
        <div className="flex shrink-0 items-center gap-3 md:gap-4">
          {/* Notifikasi */}
          <div className="relative">
            <button
              type="button"
              onClick={() => toggleMenu("notifications")}
              aria-label="Notifikasi"
              aria-expanded={openMenu === "notifications"}
              className="relative rounded-md p-2 hover:bg-white/10"
            >
              <Bell size={23} />

              {hasUnreadNotification && (
                <span className="absolute right-1 top-1 size-2 rounded-full bg-red" />
              )}
            </button>

            {openMenu === "notifications" && (
              <div className="absolute right-0 top-12 z-50 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-sm border border-baby-green bg-white text-emerald shadow-sm">
                <h2 className="px-4 py-3 font-semibold text-merald">
                  Notifikasi
                </h2>

                {notificationError && <p role="alert" className="px-4 py-2 text-sm text-red">{notificationError}</p>}
                {isLoadingNotifications ? (
                  <p role="status" className="px-4 py-5 text-sm">Memuat notifikasi...</p>
                ) : notifications.length === 0 ? (
                  <p className="px-4 py-5 text-sm">
                    Belum ada notifikasi.
                  </p>
                ) : (
                  <ul className="max-h-80 overflow-y-auto">
                    {notifications.map((notification) => (
                      <li key={notification.id}>
                        <button
                          type="button"
                          onClick={() =>
                            handleNotificationClick(notification)
                          }
                          className="w-full border-b border-baby-green px-4 py-3 text-left text-sm hover:bg-baby-green"
                        >
                          <span className="block font-semibold">
                            {notification.uploaderName} dari Tim{" "}
                            {notification.uploaderTeam}
                          </span>
                          <span className="block">
                            memublikasikan arsip: {notification.documentTitle}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* Profil */}
          <div className="relative">
            <button
              type="button"
              onClick={() => toggleMenu("profile")}
              aria-label="Menu profil"
              aria-expanded={openMenu === "profile"}
              className="inline-flex items-center gap-2 rounded-md px-1 py-2 hover:bg-white/10"
            >
              <CircleUserRound size={23} />
              <span className="hidden text-sm sm:inline">
                {user?.name ?? "Pengguna"}
              </span>
              <ChevronDown size={17} />
            </button>

            {openMenu === "profile" && (
              <div className="absolute right-0 top-12 z-50 w-56 overflow-hidden rounded-sm border border-baby-green bg-white text-emerald shadow-sm">
                <div className="border-b border-baby-green px-4 py-3">
                  <p className="font-semibold">
                  {user?.name ?? "Pengguna"}
                  </p>
                  <p className="text-sm">
                    Tim {user?.team ?? "Belum ditentukan"}
                  </p>
                </div>

                {logoutError && <p role="alert" className="px-4 py-2 text-sm text-red">{logoutError}</p>}

                {onLogout && (
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full px-4 py-3 text-left text-sm text-red transition-colors hover:bg-baby-green focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald"
                  >
                    Keluar
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};

export default TopBar;
