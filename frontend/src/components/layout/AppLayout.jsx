import { Outlet } from "react-router-dom";
import TopBar from "./TopBar";

function AppLayout({ user, onLogout }) {
    return (
        <div className="min-h-screen bg-white">
            <TopBar user={user} onLogout={onLogout} />
            <main>
                <Outlet />
            </main>
        </div>
    );

}

export default AppLayout;
