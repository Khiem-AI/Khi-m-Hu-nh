import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  ComposedChart,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import { BarChart3, TrendingUp, Layers, Table2, ChevronDown, ChevronUp } from 'lucide-react';

export interface YearlyMonthlySeriesInput {
  year: number;
  monthlyTotals: { [m: number]: number };
}

interface ThreeYearMonthlyEnergyChartProps {
  yearlyData: YearlyMonthlySeriesInput[];
  theme: 'light' | 'dark';
}

type ChartMode = 'bar' | 'combo' | 'line';

interface MonthlyChartDatum {
  monthNum: number;
  label: string;
  fullLabel: string;
  y2024: number | null;
  y2025: number | null;
  y2026: number | null;
  raw2024: number;
  raw2025: number;
  raw2026: number;
  yoy26vs25Pct: number | null;
  yoy25vs24Pct: number | null;
}

function formatCompactKwh(value: number): string {
  if (!Number.isFinite(value) || value === 0) return '0';
  if (Math.abs(value) >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1)}M`;
  }
  if (Math.abs(value) >= 1_000) {
    return `${Math.round(value / 1_000)}k`;
  }
  return String(Math.round(value));
}

export const ThreeYearMonthlyEnergyChart: React.FC<ThreeYearMonthlyEnergyChartProps> = ({
  yearlyData,
  theme,
}) => {
  const isDark = theme === 'dark';
  const [chartMode, setChartMode] = useState<ChartMode>('bar');
  const [visibleYears, setVisibleYears] = useState<{ 2024: boolean; 2025: boolean; 2026: boolean }>({
    2024: true,
    2025: true,
    2026: true,
  });
  const [showAverageLine, setShowAverageLine] = useState<boolean>(true);
  const [showDataTable, setShowDataTable] = useState<boolean>(false);

  const toggleYear = (yr: 2024 | 2025 | 2026) => {
    setVisibleYears((prev) => {
      const activeCount = Number(prev[2024]) + Number(prev[2025]) + Number(prev[2026]);
      if (prev[yr] && activeCount <= 1) return prev; // Keep at least 1 year visible
      return { ...prev, [yr]: !prev[yr] };
    });
  };

  const chartData = useMemo<MonthlyChartDatum[]>(() => {
    const map2024 = yearlyData.find((y) => y.year === 2024)?.monthlyTotals || {};
    const map2025 = yearlyData.find((y) => y.year === 2025)?.monthlyTotals || {};
    const map2026 = yearlyData.find((y) => y.year === 2026)?.monthlyTotals || {};

    return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => {
      const raw2024 = Math.round(map2024[m] || 0);
      const raw2025 = Math.round(map2025[m] || 0);
      const raw2026 = Math.round(map2026[m] || 0);

      const yoy26vs25Pct =
        raw2026 > 0 && raw2025 > 0 ? ((raw2026 - raw2025) / raw2025) * 100 : null;
      const yoy25vs24Pct =
        raw2025 > 0 && raw2024 > 0 ? ((raw2025 - raw2024) / raw2024) * 100 : null;

      return {
        monthNum: m,
        label: `T${m < 10 ? `0${m}` : m}`,
        fullLabel: `Tháng ${m < 10 ? `0${m}` : m}`,
        y2024: raw2024 > 0 ? raw2024 : null,
        y2025: raw2025 > 0 ? raw2025 : null,
        y2026: raw2026 > 0 ? raw2026 : null,
        raw2024,
        raw2025,
        raw2026,
        yoy26vs25Pct,
        yoy25vs24Pct,
      };
    });
  }, [yearlyData]);

  const insights = useMemo(() => {
    const allPositiveEntries: Array<{ year: number; month: number; value: number }> = [];
    let ytd2026 = 0;
    let ytd2025SameMonths = 0;
    let ytdMonthsCount = 0;

    chartData.forEach((d) => {
      if (visibleYears[2024] && d.raw2024 > 0) {
        allPositiveEntries.push({ year: 2024, month: d.monthNum, value: d.raw2024 });
      }
      if (visibleYears[2025] && d.raw2025 > 0) {
        allPositiveEntries.push({ year: 2025, month: d.monthNum, value: d.raw2025 });
      }
      if (visibleYears[2026] && d.raw2026 > 0) {
        allPositiveEntries.push({ year: 2026, month: d.monthNum, value: d.raw2026 });
      }
      if (d.raw2026 > 0 && d.raw2025 > 0) {
        ytd2026 += d.raw2026;
        ytd2025SameMonths += d.raw2025;
        ytdMonthsCount += 1;
      }
    });

    const overallAvg =
      allPositiveEntries.length > 0
        ? Math.round(
            allPositiveEntries.reduce((acc, item) => acc + item.value, 0) /
              allPositiveEntries.length
          )
        : 0;

    let peak: { year: number; month: number; value: number } | null = null;
    let trough: { year: number; month: number; value: number } | null = null;
    allPositiveEntries.forEach((entry) => {
      if (!peak || entry.value > peak.value) peak = entry;
      if (!trough || entry.value < trough.value) trough = entry;
    });

    const ytdDeltaPct =
      ytdMonthsCount > 0 && ytd2025SameMonths > 0
        ? ((ytd2026 - ytd2025SameMonths) / ytd2025SameMonths) * 100
        : null;

    return {
      hasAnyData: allPositiveEntries.length > 0,
      overallAvg,
      peak: peak as { year: number; month: number; value: number } | null,
      trough: trough as { year: number; month: number; value: number } | null,
      ytdDeltaPct,
      ytdMonthsCount,
    };
  }, [chartData, visibleYears]);

  const colors = {
    y2024: isDark ? '#94a3b8' : '#64748b',
    y2025: isDark ? '#22d3ee' : '#0891b2',
    y2026: isDark ? '#818cf8' : '#4f46e5',
    avg: isDark ? '#fbbf24' : '#d97706',
    grid: isDark ? '#1e293b' : '#e2e8f0',
    axis: isDark ? '#94a3b8' : '#64748b',
  };

  const renderTooltip = ({
    active,
    payload,
  }: {
    active?: boolean;
    payload?: ReadonlyArray<{ payload?: MonthlyChartDatum }>;
  }) => {
    if (!active || !payload || payload.length === 0) return null;
    const row = payload[0]?.payload;
    if (!row) return null;

    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 shadow-xl px-3.5 py-3 text-xs backdrop-blur-sm min-w-[220px]">
        <div className="font-bold text-slate-900 dark:text-slate-100 border-b border-slate-200 dark:border-slate-800 pb-1.5 mb-2 flex items-center justify-between gap-3">
          <span>{row.fullLabel}</span>
          <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
            Sản lượng (kWh)
          </span>
        </div>

        <div className="space-y-1.5 font-mono tabular-nums">
          {visibleYears[2026] && (
            <div className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 font-sans text-slate-700 dark:text-slate-200 font-semibold">
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: colors.y2026 }}
                />
                Năm 2026
              </span>
              <span className="font-bold text-indigo-600 dark:text-indigo-400">
                {row.raw2026 > 0 ? `${row.raw2026.toLocaleString('vi-VN')} kWh` : 'Chưa có số liệu'}
              </span>
            </div>
          )}

          {visibleYears[2025] && (
            <div className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 font-sans text-slate-700 dark:text-slate-200">
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: colors.y2025 }}
                />
                Năm 2025
              </span>
              <span className="font-semibold text-cyan-700 dark:text-cyan-400">
                {row.raw2025 > 0 ? `${row.raw2025.toLocaleString('vi-VN')} kWh` : '—'}
              </span>
            </div>
          )}

          {visibleYears[2024] && (
            <div className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 font-sans text-slate-600 dark:text-slate-300">
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: colors.y2024 }}
                />
                Năm 2024
              </span>
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                {row.raw2024 > 0 ? `${row.raw2024.toLocaleString('vi-VN')} kWh` : '—'}
              </span>
            </div>
          )}
        </div>

        {(row.yoy26vs25Pct !== null || row.yoy25vs24Pct !== null) && (
          <div className="mt-2.5 pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1 text-[11px]">
            {row.yoy26vs25Pct !== null && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-500 dark:text-slate-400">2026 so với 2025:</span>
                <span
                  className={`font-mono tabular-nums font-bold ${
                    row.yoy26vs25Pct > 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {row.yoy26vs25Pct > 0 ? 'Tăng +' : 'Giảm '}
                  {row.yoy26vs25Pct.toFixed(1)}%
                </span>
              </div>
            )}
            {row.yoy25vs24Pct !== null && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-500 dark:text-slate-400">2025 so với 2024:</span>
                <span
                  className={`font-mono tabular-nums font-semibold ${
                    row.yoy25vs24Pct > 0
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {row.yoy25vs24Pct > 0 ? 'Tăng +' : 'Giảm '}
                  {row.yoy25vs24Pct.toFixed(1)}%
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
      {/* Header + Chart Mode Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3.5">
        <div className="space-y-0.5">
          <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
            So Sánh Tổng Năng Lượng Theo Từng Tháng Qua 3 Năm (2024 - 2025 - 2026)
          </h4>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Cùng trục sản lượng kWh (T01 – T12) để dễ nhận diện mùa cao điểm, thấp điểm và xu hướng tăng giảm qua các năm
          </p>
        </div>

        {/* Interactive Chart Type Segmented Control */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 self-start lg:self-auto">
          <button
            type="button"
            onClick={() => setChartMode('bar')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 ${
              chartMode === 'bar'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            Cột nhóm
          </button>
          <button
            type="button"
            onClick={() => setChartMode('combo')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 ${
              chartMode === 'combo'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Kết hợp (Cột + Đường)
          </button>
          <button
            type="button"
            onClick={() => setChartMode('line')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 ${
              chartMode === 'line'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            Đường xu hướng
          </button>
        </div>
      </div>

      {/* Interactive Year Filter Legend + Clean Unboxed Insights Metadata */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          {([2024, 2025, 2026] as const).map((yr) => {
            const active = visibleYears[yr];
            const color = yr === 2024 ? colors.y2024 : yr === 2025 ? colors.y2025 : colors.y2026;
            const roleHint =
              chartMode === 'combo'
                ? yr === 2026
                  ? 'Cột'
                  : yr === 2025
                    ? 'Đường liền'
                    : 'Đường đứt'
                : null;
            return (
              <button
                key={yr}
                type="button"
                onClick={() => toggleYear(yr)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-slate-100 dark:bg-slate-800/80 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100'
                    : 'bg-transparent border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-600 line-through'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: color, opacity: active ? 1 : 0.35 }}
                />
                <span>Năm {yr}</span>
                {roleHint && (
                  <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                    ({roleHint})
                  </span>
                )}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setShowAverageLine((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium transition whitespace-nowrap shrink-0 ${
              showAverageLine
                ? 'bg-amber-50 dark:bg-amber-500/10 border-amber-300 dark:border-amber-500/30 text-amber-800 dark:text-amber-300'
                : 'bg-transparent border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-600'
            }`}
          >
            <span className="w-3 border-t-2 border-dashed border-amber-500" />
            <span>Mức TB ({insights.overallAvg.toLocaleString('vi-VN')} kWh)</span>
          </button>
        </div>

        {/* Unboxed Quantitative Summary Strip */}
        {insights.hasAnyData && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
            {insights.peak && (
              <span>
                Cao nhất:{' '}
                <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  T{insights.peak.month < 10 ? `0${insights.peak.month}` : insights.peak.month}/{insights.peak.year} ({insights.peak.value.toLocaleString('vi-VN')} kWh)
                </strong>
              </span>
            )}
            {insights.trough && (
              <>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                <span>
                  Thấp nhất:{' '}
                  <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    T{insights.trough.month < 10 ? `0${insights.trough.month}` : insights.trough.month}/{insights.trough.year} ({insights.trough.value.toLocaleString('vi-VN')} kWh)
                  </strong>
                </span>
              </>
            )}
            {insights.ytdDeltaPct !== null && (
              <>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                <span>
                  Cùng kỳ 2026 vs 2025 ({insights.ytdMonthsCount}T):{' '}
                  <strong
                    className={`font-mono tabular-nums ${
                      insights.ytdDeltaPct > 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {insights.ytdDeltaPct > 0 ? 'Tăng +' : 'Giảm '}
                    {insights.ytdDeltaPct.toFixed(1)}%
                  </strong>
                </span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Main Chart Viewport */}
      {!insights.hasAnyData ? (
        <div className="h-[320px] flex items-center justify-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500">
          Chưa có dữ liệu sản lượng kWh trong giai đoạn 2024 – 2026.
        </div>
      ) : (
        <div className="w-full h-[360px] pt-1">
          <ResponsiveContainer width="100%" height="100%">
            {chartMode === 'bar' ? (
              <BarChart
                data={chartData}
                margin={{ top: 12, right: 16, left: 4, bottom: 4 }}
                barGap={3}
                barCategoryGap="22%"
              >
                <CartesianGrid strokeDasharray="3 3" stroke={colors.grid} vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: colors.axis, fontSize: 12 }}
                  axisLine={{ stroke: colors.grid }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={formatCompactKwh}
                  tick={{ fill: colors.axis, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={54}
                />
                <Tooltip
                  content={renderTooltip}
                  cursor={{ fill: isDark ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.04)' }}
                />
                {showAverageLine && insights.overallAvg > 0 && (
                  <ReferenceLine
                    y={insights.overallAvg}
                    stroke={colors.avg}
                    strokeDasharray="5 4"
                    strokeWidth={1.5}
                  />
                )}
                {visibleYears[2024] && (
                  <Bar
                    dataKey="y2024"
                    name="Năm 2024"
                    fill={colors.y2024}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={22}
                  />
                )}
                {visibleYears[2025] && (
                  <Bar
                    dataKey="y2025"
                    name="Năm 2025"
                    fill={colors.y2025}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={22}
                  />
                )}
                {visibleYears[2026] && (
                  <Bar
                    dataKey="y2026"
                    name="Năm 2026"
                    fill={colors.y2026}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={22}
                  />
                )}
              </BarChart>
            ) : chartMode === 'combo' ? (
              <ComposedChart
                data={chartData}
                margin={{ top: 12, right: 16, left: 4, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={colors.grid} vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: colors.axis, fontSize: 12 }}
                  axisLine={{ stroke: colors.grid }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={formatCompactKwh}
                  tick={{ fill: colors.axis, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={54}
                />
                <Tooltip
                  content={renderTooltip}
                  cursor={{ fill: isDark ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.04)' }}
                />
                {showAverageLine && insights.overallAvg > 0 && (
                  <ReferenceLine
                    y={insights.overallAvg}
                    stroke={colors.avg}
                    strokeDasharray="5 4"
                    strokeWidth={1.5}
                  />
                )}
                {visibleYears[2026] && (
                  <Bar
                    dataKey="y2026"
                    name="Năm 2026 (Thực tế)"
                    fill={colors.y2026}
                    fillOpacity={0.85}
                    radius={[5, 5, 0, 0]}
                    maxBarSize={34}
                  />
                )}
                {visibleYears[2024] && (
                  <Line
                    type="monotone"
                    dataKey="y2024"
                    name="Năm 2024 (Nền)"
                    stroke={colors.y2024}
                    strokeWidth={2}
                    strokeDasharray="5 4"
                    dot={{ r: 3, fill: colors.y2024 }}
                    activeDot={{ r: 5 }}
                    connectNulls={false}
                  />
                )}
                {visibleYears[2025] && (
                  <Line
                    type="monotone"
                    dataKey="y2025"
                    name="Năm 2025 (Cùng kỳ)"
                    stroke={colors.y2025}
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: colors.y2025 }}
                    activeDot={{ r: 6 }}
                    connectNulls={false}
                  />
                )}
              </ComposedChart>
            ) : (
              <LineChart
                data={chartData}
                margin={{ top: 12, right: 16, left: 4, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={colors.grid} vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: colors.axis, fontSize: 12 }}
                  axisLine={{ stroke: colors.grid }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={formatCompactKwh}
                  tick={{ fill: colors.axis, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={54}
                />
                <Tooltip content={renderTooltip} />
                {showAverageLine && insights.overallAvg > 0 && (
                  <ReferenceLine
                    y={insights.overallAvg}
                    stroke={colors.avg}
                    strokeDasharray="5 4"
                    strokeWidth={1.5}
                  />
                )}
                {visibleYears[2024] && (
                  <Line
                    type="monotone"
                    dataKey="y2024"
                    name="Năm 2024"
                    stroke={colors.y2024}
                    strokeWidth={2}
                    strokeDasharray="5 4"
                    dot={{ r: 3, fill: colors.y2024 }}
                    activeDot={{ r: 5 }}
                    connectNulls={false}
                  />
                )}
                {visibleYears[2025] && (
                  <Line
                    type="monotone"
                    dataKey="y2025"
                    name="Năm 2025"
                    stroke={colors.y2025}
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: colors.y2025 }}
                    activeDot={{ r: 6 }}
                    connectNulls={false}
                  />
                )}
                {visibleYears[2026] && (
                  <Line
                    type="monotone"
                    dataKey="y2026"
                    name="Năm 2026"
                    stroke={colors.y2026}
                    strokeWidth={3}
                    dot={{ r: 4, fill: colors.y2026 }}
                    activeDot={{ r: 6 }}
                    connectNulls={false}
                  />
                )}
              </LineChart>
            )}
          </ResponsiveContainer>
        </div>
      )}

      {/* Collapsible Exact Numbers Table */}
      <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setShowDataTable((prev) => !prev)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-cyan-600 dark:hover:text-cyan-400 transition"
        >
          <Table2 className="w-3.5 h-3.5" />
          <span>{showDataTable ? 'Ẩn bảng số liệu đối chiếu 12 tháng' : 'Xem bảng số liệu đối chiếu chi tiết 12 tháng'}</span>
          {showDataTable ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>

        {showDataTable && (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 px-2.5 text-left font-semibold">Tháng</th>
                  <th className="py-2 px-2.5 text-right font-semibold">2024 (kWh)</th>
                  <th className="py-2 px-2.5 text-right font-semibold">2025 (kWh)</th>
                  <th className="py-2 px-2.5 text-right font-semibold">2026 (kWh)</th>
                  <th className="py-2 px-2.5 text-right font-semibold">2026 vs 2025</th>
                  <th className="py-2 px-2.5 text-right font-semibold">2025 vs 2024</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 font-mono tabular-nums">
                {chartData.map((row) => (
                  <tr
                    key={row.monthNum}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-2 px-2.5 font-sans font-semibold text-slate-800 dark:text-slate-200">
                      {row.fullLabel}
                    </td>
                    <td className="py-2 px-2.5 text-right text-slate-600 dark:text-slate-300">
                      {row.raw2024 > 0 ? row.raw2024.toLocaleString('vi-VN') : '—'}
                    </td>
                    <td className="py-2 px-2.5 text-right text-cyan-700 dark:text-cyan-400 font-semibold">
                      {row.raw2025 > 0 ? row.raw2025.toLocaleString('vi-VN') : '—'}
                    </td>
                    <td className="py-2 px-2.5 text-right text-indigo-700 dark:text-indigo-400 font-bold">
                      {row.raw2026 > 0 ? row.raw2026.toLocaleString('vi-VN') : '—'}
                    </td>
                    <td className="py-2 px-2.5 text-right">
                      {row.yoy26vs25Pct !== null ? (
                        <span
                          className={`font-bold ${
                            row.yoy26vs25Pct > 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {row.yoy26vs25Pct > 0 ? '+' : ''}
                          {row.yoy26vs25Pct.toFixed(1)}%
                        </span>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-600">—</span>
                      )}
                    </td>
                    <td className="py-2 px-2.5 text-right">
                      {row.yoy25vs24Pct !== null ? (
                        <span
                          className={
                            row.yoy25vs24Pct > 0
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }
                        >
                          {row.yoy25vs24Pct > 0 ? '+' : ''}
                          {row.yoy25vs24Pct.toFixed(1)}%
                        </span>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-600">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
