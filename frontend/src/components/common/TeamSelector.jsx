//untuk tim selector saat log in dan atau sign up
import {
    BriefcaseBusiness,
    HandCoins,
    Laptop,
} from "lucide-react";

const teamIcons = {
    Pemasaran: BriefcaseBusiness,
    Produksi: Laptop,
    Keuangan: HandCoins,
};

const TeamSelector = ({ label, value, onChange, error, teams = [] }) => {

    return (
        <fieldset className="w-full">
            <legend className="mb-6 w-full text-center text-2xl font-medium text-emerald">
                {label}
            </legend>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-5">
                {teams.map((teamItem) => {
                    const team = teamItem.label || teamItem.team_name;
                    const teamValue = String(teamItem.value ?? teamItem.team_id);
                    const Icon = teamIcons[team] || BriefcaseBusiness;
                    const isSelected = value === teamValue;

                    return (
                        <label
                            key={team}
                            className="cursor-pointer rounded-2xl focus-within:ring-2 focus-within:ring-emerald focus-within:ring-offset-2"
                        >
                            <input
                                type="radio"
                                name="team"
                                value={teamValue}
                                checked={isSelected}
                                onChange={() => onChange(teamValue)}
                                aria-invalid={Boolean(error)}
                                className="sr-only"
                            />

                            <span
                                className={`flex min-h-32 flex-col items-center justify-center gap-2 rounded-2xl border px-3 py-5 text-center text-md font-medium text-emerald shadow-md transition ${
                                    isSelected
                                        ? "border-emerald bg-baby-green"
                                        : "border-emerald/20 bg-white hover:shadow-lg"
                                }`}
                            >
                                <Icon size={42} aria-hidden="true" />
                                <span>{team}</span>
                            </span>
                        </label>
                    );
                })}
            </div>

            {error && (
                <p className="mt-2 text-center text-sm text-red-600" role="alert">
                    {error}
                </p>
            )}
        </fieldset>
    );
};

export default TeamSelector;
