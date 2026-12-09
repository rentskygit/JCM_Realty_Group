import { Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import type { ReportChart, ReportSection } from "@/lib/dashboard";

// Un solo color (azul de la marca) para todas las series: cada gráfica tiene una sola serie,
// así que el color no codifica nada y el significado queda en el título y los ejes.
const SERIES = "var(--brand-blue)";

function ChartBody({ chart }: { chart: ReportChart }) {
  const config: ChartConfig = { value: { label: chart.unit ?? "Total", color: SERIES } };
  const data = chart.data;
  if (chart.kind === "line")
    return (
      <ChartContainer config={config} className="aspect-auto h-64 w-full">
        <LineChart data={data} margin={{ left: 0, right: 12, top: 8 }}>
          <CartesianGrid vertical={false} strokeOpacity={0.4} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={24} tickMargin={8} />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={36} />
          <ChartTooltip cursor={{ strokeOpacity: 0.3 }} content={<ChartTooltipContent />} />
          <Line
            dataKey="value"
            type="monotone"
            stroke="var(--color-value)"
            strokeWidth={2}
            dot={data.length <= 31 ? { r: 3 } : false}
            activeDot={{ r: 5 }}
          />
        </LineChart>
      </ChartContainer>
    );
  if (chart.kind === "column")
    return (
      <ChartContainer config={config} className="aspect-auto h-64 w-full">
        <BarChart data={data} margin={{ left: 0, right: 12, top: 8 }}>
          <CartesianGrid vertical={false} strokeOpacity={0.4} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} interval={0} />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={36} />
          <ChartTooltip cursor={{ fillOpacity: 0.08 }} content={<ChartTooltipContent />} />
          <Bar dataKey="value" fill="var(--color-value)" radius={[4, 4, 0, 0]} maxBarSize={48} />
        </BarChart>
      </ChartContainer>
    );
  // Barras horizontales: para nombres largos (propiedades, agentes, roles).
  const rows = data.slice(0, 10);
  return (
    <ChartContainer
      config={config}
      className="aspect-auto w-full"
      style={{ height: Math.max(120, rows.length * 36 + 24) }}
    >
      <BarChart data={rows} layout="vertical" margin={{ left: 0, right: 24, top: 4 }}>
        <CartesianGrid horizontal={false} strokeOpacity={0.4} />
        <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} />
        <YAxis
          type="category"
          dataKey="label"
          tickLine={false}
          axisLine={false}
          width={170}
          tickFormatter={(v: string) => (v.length > 26 ? `${v.slice(0, 25)}…` : v)}
        />
        <ChartTooltip cursor={{ fillOpacity: 0.08 }} content={<ChartTooltipContent />} />
        <Bar dataKey="value" fill="var(--color-value)" radius={[0, 4, 4, 0]} maxBarSize={22} />
      </BarChart>
    </ChartContainer>
  );
}

export function ChartCard({ chart }: { chart: ReportChart }) {
  const empty = !chart.data.length || chart.data.every((d) => d.value === 0);
  return (
    <figure className="min-w-0 rounded-lg border border-border bg-background p-4">
      <figcaption className="mb-3 text-sm font-semibold">{chart.title}</figcaption>
      {empty ? (
        <p className="flex h-32 items-center justify-center text-sm text-muted-foreground">
          {chart.empty || "No data for this period."}
        </p>
      ) : (
        <>
          <ChartBody chart={chart} />
          <details className="mt-2 text-xs">
            <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
              View data as table
            </summary>
            <table className="mt-2 w-full text-left">
              <thead>
                <tr className="border-b border-border">
                  <th className="py-1 font-medium">Item</th>
                  <th className="py-1 text-right font-medium">{chart.unit ?? "Total"}</th>
                </tr>
              </thead>
              <tbody>
                {chart.data.map((d) => (
                  <tr key={d.label} className="border-b border-border/50">
                    <td className="py-1">{d.label}</td>
                    <td className="py-1 text-right tabular-nums">
                      {d.value.toLocaleString("en-US")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </figure>
  );
}

export function StatTiles({ stats }: { stats: ReportSection["stats"] }) {
  if (!stats.length) return null;
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {stats.map((s) => (
        <div key={s.label} className="rounded-lg border border-border bg-background p-4">
          <dt className="text-xs text-muted-foreground">{s.label}</dt>
          <dd className="mt-1 text-2xl font-bold tabular-nums">
            {typeof s.value === "number" ? s.value.toLocaleString("en-US") : s.value}
          </dd>
          {s.hint && <p className="mt-0.5 text-xs text-muted-foreground">{s.hint}</p>}
        </div>
      ))}
    </dl>
  );
}
