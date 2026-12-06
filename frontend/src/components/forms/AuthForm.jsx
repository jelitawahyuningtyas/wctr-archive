import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AuthLayout from "../layout/AuthLayout";
import TeamSelector from "../common/TeamSelector";
import FormField from "../forms/FormField";
import Button from "../ui/Button";

const AuthForm = ({ mode, onLogin, onSignup, teams = [], isTeamsLoading = false, teamsError = "", onRetryTeams }) => {
    const isSignup = mode === "signup";
    const navigate = useNavigate();

    const [formData, setFormData] = useState({
        team: "",
        username: "",
        email: "",
        password: "",
    });
    const [teamError, setTeamError] = useState("");
    const [status, setStatus] = useState(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const handleFieldChange = (event) => {
        const { name, value } = event.target;

        setFormData((previousData) => ({
            ...previousData,
            [name]: value,
        }));
        setStatus(null);
    };

    const handleTeamChange = (team) => {
        setFormData((previousData) => ({
            ...previousData,
            team,
        }));
        setTeamError("");
        setStatus(null);
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        setStatus(null);

        if (!formData.team) {
            setTeamError("Pilih tim terlebih dahulu.");
            return;
        }

        setTeamError("");

        const submitAction = isSignup ? onSignup : onLogin;

        if (typeof submitAction !== "function") {
            setStatus({
                type: "info",
                
            });
            return;
        }

        setIsSubmitting(true);

        try {
            const result = await submitAction(formData);

            if (isSignup) {
                if (result === false) {
                    setStatus({
                        type: "error",
                        message: "Pendaftaran gagal. Coba periksa kembali data.",
                    });
                    return;
                }

                setStatus({
                    type: "success",
                    message: "Akun berhasil dibuat. Silakan login.",
                });
                return;
            }

            if (!result) {
                setStatus({
                    type: "error",
                    message: "Username, password, atau tim tidak sesuai.",
                });
                return;
            }

            navigate("/");
        } catch (error) {
            setStatus({
                type: "error",
                message: error.message || "Terjadi kesalahan. Coba lagi.",
            });
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <AuthLayout>
            <form onSubmit={handleSubmit} className="w-full">
                <TeamSelector
                    label={
                        isSignup
                            ? "Pilih role untuk didaftarkan"
                            : "Masuk sebagai"
                    }
                    value={formData.team}
                    onChange={handleTeamChange}
                    error={teamError}
                    teams={teams}
                />

                {isTeamsLoading && (
                    <p className="mt-3 text-center text-sm text-slate-600" role="status">
                        Memuat daftar tim...
                    </p>
                )}
                {!isTeamsLoading && teamsError && (
                    <div className="mt-3 text-center" role="alert">
                        <p className="text-sm text-red-600">
                            Daftar tim tidak dapat dimuat. Periksa koneksi lalu coba lagi.
                        </p>
                        <button
                            type="button"
                            onClick={onRetryTeams}
                            className="mt-2 text-sm font-medium text-emerald underline"
                        >
                            Coba lagi
                        </button>
                    </div>
                )}
                {!isTeamsLoading && !teamsError && teams.length === 0 && (
                    <p className="mt-3 text-center text-sm text-slate-600" role="status">
                        Belum ada tim yang tersedia.
                    </p>
                )}

                <div className="mt-10 space-y-4">
                    <FormField
                        id="username"
                        name="username"
                        label="Username"
                        type="text"
                        placeholder="Ketik di sini..."
                        value={formData.username}
                        onChange={handleFieldChange}
                        required
                    />

                    {isSignup && (
                        <FormField
                            id="email"
                            name="email"
                            label="Email"
                            type="email"
                            placeholder="Ketik di sini..."
                            value={formData.email}
                            onChange={handleFieldChange}
                            required
                        />
                    )}

                    <FormField
                        id="password"
                        name="password"
                        label="Password"
                        type="password"
                        placeholder="Ketik di sini..."
                        value={formData.password}
                        onChange={handleFieldChange}
                        required
                    />
                </div>

                <div className="mt-8 flex flex-col items-center">
                    <Button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-64 max-w-full rounded-full"
                    >
                        {isSubmitting
                            ? "Memproses..."
                            : isSignup
                              ? "Sign Up"
                              : "Login"}
                    </Button>

                    {status && (
                        <p
                            className={`mt-4 text-center text-sm ${
                                status.type === "error"
                                    ? "text-red-600"
                                    : status.type === "success"
                                      ? "text-emerald"
                                      : "text-gray-600"
                            }`}
                            role={status.type === "error" ? "alert" : "status"}
                        >
                            {status.message}
                        </p>
                    )}

                    <p className="mt-4 text-center text-sm text-black">
                        {isSignup ? "Sudah punya akun? " : "Belum punya akun? "}
                        <Link
                            to={isSignup ? "/login" : "/signup"}
                            className="font-medium text-emerald hover:underline"
                        >
                            {isSignup ? "Login" : "Sign Up"}
                        </Link>
                    </p>
                </div>
            </form>
        </AuthLayout>
    );
};

export default AuthForm;
