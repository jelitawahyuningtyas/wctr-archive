import { useState } from "react";
import { useNavigate } from "react-router-dom";
import SearchBar from "../../components/ui/SearchBar";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const EMPTY_TEAMS = [];

const ANALYTIC_COLORS = ["#F62440", "#FFBC1F", "#33D1FF", "#B899EB", "#71DD8C"];
const DISTRIBUTION_COLORS = ["#FF52C2", "#023EBA", "#BD43FF"];

function getDistributionColor(teamName, index) {
  const name = teamName.toLocaleLowerCase("id-ID");
  if (name.includes("pemasaran")) return DISTRIBUTION_COLORS[0];
  if (name.includes("produksi")) return DISTRIBUTION_COLORS[1];
  if (name.includes("keuangan")) return DISTRIBUTION_COLORS[2];
  return DISTRIBUTION_COLORS[index % DISTRIBUTION_COLORS.length];
}

function SummaryCard({ title, value }) {
  return (
    <article className="rounded-2xl border border-black/[0.035] bg-[#F9F9FA] px-5 py-4 shadow-[0_2px_10px_rgba(25,38,45,0.035)] sm:px-6 sm:py-5">
      <p className="text-sm font-medium text-[#56616D]">{title}</p>
      <div className="mt-1 flex items-end justify-between gap-3">
        <p className="text-3xl font-semibold leading-none tracking-tight text-[#173E42] tabular-nums" aria-live="polite">
          {value}
        </p>
        <span className="pb-0.5 text-[11px] font-medium text-[#64717B] sm:text-xs">Dokumen Diarsipkan</span>
      </div>
    </article>
  );
}

function wrapCategoryLabel(label, maxCharacters = 13) {
  const words = String(label).split(/\s+/);
  const lines = [];
  let line = "";

  for (const word of words) {
    const nextLine = line ? `${line} ${word}` : word;
    if (nextLine.length <= maxCharacters) {
      line = nextLine;
    } else {
      if (line) lines.push(line);
      line = word;
    }
  }

  if (line) lines.push(line);
  return lines;
}

function CategoryAxisTick({ x, y, payload }) {
  const lines = wrapCategoryLabel(payload?.value);

  return (
    <text x={x} y={y + 12} textAnchor="middle" fill="#66737B" fontSize={10}>
      {lines.map((line, index) => (
        <tspan key={`${line}-${index}`} x={x} dy={index === 0 ? 0 : 12}>
          {line}
        </tspan>
      ))}
    </text>
  );
}

function TeamBarChart({ team }) {
  const documentTypes = team.document_types.map((item, index) => ({
    name: item.document_type_name,
    count: Number(item.archive_count) || 0,
    color: ANALYTIC_COLORS[index % ANALYTIC_COLORS.length],
  }));
  return (
    <section className="rounded-2xl border border-[#E9EEF0] bg-[#F9F9FA] p-4 sm:p-5" aria-label={`Statistik Analitik Tim ${team.team_name}`}>
      <div className="mb-1 flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-[#25343D] sm:text-[15px]">Statistik Analitik Tim {team.team_name}</h3>
        <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-xs font-medium text-[#64717B] ring-1 ring-black/[0.04]">
          {team.total_count} arsip
        </span>
      </div>
      <div className="h-[166px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={documentTypes}
            margin={{ top: 14, right: 10, bottom: 0, left: 10 }}
            barCategoryGap="24%"
            accessibilityLayer
          >
            <CartesianGrid vertical={false} stroke="#E8EEF0" strokeDasharray="3 4" />
            <XAxis
              dataKey="name"
              axisLine={false}
              tickLine={false}
              interval={0}
              tick={<CategoryAxisTick />}
              tickMargin={8}
              height={54}
            />
            <YAxis
              allowDecimals={false}
              domain={[0, (max) => Math.max(max, 1) * 1.2]}
              tick={false}
              tickLine={false}
              axisLine={false}
              width={0}
            />
            <Tooltip
              cursor={{ fill: "rgba(33, 62, 70, 0.045)" }}
              contentStyle={{ border: "1px solid #E8ECEE", borderRadius: 12, boxShadow: "0 8px 24px rgba(26, 44, 52, .10)" }}
              formatter={(value) => [`${value} arsip`, "Jumlah"]}
            />
            <Bar dataKey="count" name="Jumlah arsip" radius={[6, 6, 0, 0]} maxBarSize={28}>
              {documentTypes.map((item) => (
                <Cell key={`${team.team_id}-${item.name}`} fill={item.color} />
              ))}
              <LabelList
                dataKey="count"
                position="top"
                formatter={(value) => value}
                fill="#46535C"
                fontSize={11}
                offset={5}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}

function DistributionChart({ teams }) {
  const distribution = teams.map((team, index) => ({
    name: team.team_name,
    value: Number(team.total_count) || 0,
    color: getDistributionColor(team.team_name, index),
  }));
  const total = distribution.reduce((sum, team) => sum + team.value, 0);
  const highestCount = Math.max(...distribution.map((team) => team.value), 1);

  return (
    <aside className="rounded-2xl border border-[#E9EEF0] bg-[#F9F9FA] p-5 sm:p-6" aria-labelledby="distribution-title">
      <div>
        <h2 id="distribution-title" className="text-lg font-semibold tracking-tight text-[#25343D]">Distribusi Publikasi Pengarsipan</h2>
      </div>

      <div className="relative mx-auto mt-3 h-[210px] w-full max-w-[280px]" role="img" aria-label={`Distribusi publikasi: ${distribution.map((team) => `${team.name} ${team.value}`).join(", ")}`}>
        <div className="pointer-events-none absolute inset-[18%] rounded-full border-[25px] border-[#E9ECEF]" aria-hidden="true" />
        <ResponsiveContainer width="100%" height="100%">
          <PieChart accessibilityLayer>
            <Pie
              data={distribution}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius="57%"
              outerRadius="84%"
              paddingAngle={total > 0 ? 3 : 0}
              stroke="none"
              isAnimationActive={false}
            >
              {distribution.map((team) => (
                <Cell key={team.name} fill={team.color} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{ border: "1px solid #E8ECEE", borderRadius: 12, boxShadow: "0 8px 24px rgba(26, 44, 52, .10)" }}
              formatter={(value) => [`${value} arsip`, "Jumlah"]}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[11px] font-medium uppercase tracking-[0.1em] text-[#8A949B]">Total arsip</span>
          <span className="mt-1 text-3xl font-semibold tracking-tight text-[#173E42] tabular-nums">{total}</span>
        </div>
      </div>

      <ul className="mt-3 space-y-5" aria-label="Legenda distribusi arsip per tim">
        {distribution.map((team) => (
          <li key={team.name}>
            <div className="mb-2 flex items-center justify-between gap-4">
              <span className="flex min-w-0 items-center gap-2.5">
                <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: team.color }} aria-hidden="true" />
                <span className="truncate text-sm font-semibold text-[#35434B]">{team.name}</span>
              </span>
              <span className="text-sm font-semibold tabular-nums text-[#25343D]">{team.value}</span>
            </div>
            <div className="h-3 overflow-hidden rounded-full bg-[#E6ECEE]" role="img" aria-label={`${team.name}: ${team.value} arsip`}>
              <div
                className="h-full rounded-full transition-[width] duration-300"
                style={{ width: `${(team.value / highestCount) * 100}%`, backgroundColor: team.color }}
              />
            </div>
          </li>
        ))}
      </ul>
    </aside>
  );
}

function HomePage({ user, dashboard, isLoading = false, error = "" }) {
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState("");
  const teams = dashboard?.teams ?? EMPTY_TEAMS;
  const summary = dashboard?.summary || {};

  return (
    <main className="min-h-[calc(100vh-5rem)] bg-[#F7F8F9]">
      <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <section className="grid items-center gap-5 sm:grid-cols-[minmax(0,1fr)_minmax(18rem,0.8fr)] sm:gap-8" aria-label="Sapaan dan pencarian arsip">
          <h1 className="text-2xl font-semibold tracking-tight text-[#172D32] sm:text-[28px]">Hai Tim {user?.team || "WCTR"}!</h1>
          <form onSubmit={(event) => { event.preventDefault(); navigate(`/arsip-perusahaan?search=${encodeURIComponent(searchTerm.trim())}`); }} role="search">
            <SearchBar value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder="Cari..." className="min-h-11" />
          </form>
        </section>

        {error && (
          <div role="alert" className="mt-5 rounded-xl border border-red/25 bg-red/5 px-4 py-3 text-sm text-red">
            Ringkasan dashboard gagal dimuat: {error}
          </div>
        )}

        <section className="mt-7" aria-labelledby="summary-heading">
          <div className="mb-3">
            <h2 id="summary-heading" className="text-lg font-semibold tracking-tight text-[#25343D]">Ringkasan arsip</h2>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <SummaryCard title="Arsip Saya" value={isLoading ? "—" : summary.own_team_count ?? 0} />
            <SummaryCard title="Arsip Tim Lain" value={isLoading ? "—" : summary.other_teams_count ?? 0} />
            <SummaryCard title="Total Arsip Perusahaan" value={isLoading ? "—" : summary.total_count ?? 0} />
          </div>
        </section>

        <section className="mt-7 grid items-start gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(19rem,0.8fr)]" aria-label="Analitik arsip">
          <div className="min-w-0 space-y-4">
            {isLoading ? (
              <p role="status" className="rounded-2xl bg-white py-12 text-center text-sm text-emerald">Memuat statistik arsip...</p>
            ) : teams.length === 0 ? (
              <p className="rounded-2xl bg-white py-12 text-center text-sm text-dark-grey-green/70">Data tim belum tersedia.</p>
            ) : (
              teams.map((team) => <TeamBarChart key={team.team_id} team={team} />)
            )}
          </div>

          {isLoading ? (
            <aside role="status" className="rounded-2xl border border-black/[0.035] bg-white py-12 text-center text-sm text-emerald">Memuat distribusi...</aside>
          ) : teams.length === 0 ? (
            <aside className="rounded-2xl border border-black/[0.035] bg-white py-12 text-center text-sm text-dark-grey-green/70">Data tim belum tersedia.</aside>
          ) : (
            <DistributionChart teams={teams} />
          )}
        </section>
      </div>
    </main>
  );
}

export default HomePage;
