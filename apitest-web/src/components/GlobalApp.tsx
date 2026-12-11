import { useEffect, useState } from "react";
import { Form, Input, Modal, Pagination, Select, Switch, message } from "antd";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Activity, ArrowRight, CheckCircle2, FileText, Folder, FolderGit2, Globe, Layers, LayoutDashboard, ListChecks, Pencil, Plug, Plus, RefreshCw, Settings, ShieldAlert, Target, Trash2, Workflow, type LucideIcon } from "lucide-react";
import { api, isStatsTimeoutError, type Preferences, type ProjectMetric, type StatsFailures, type StatsOverview, type StatsProjectMetric, type StatsProjectRow, type StatsTrendBucket, type WorkerFleet, type WorkerMode } from "../api";
import { useDebounced } from "../hooks/useDebounced";
import { useRecordLastPage } from "../hooks/useRecordLastPage";
import { useAuthStore } from "../stores/authStore";
import { normalizeThemeMode, type ModePreference } from "../theme";
import { Delta, Empty, HelpTip, Readout, Status, ThemeQuickSwitch } from "../ui";
import { Donut, LineChart, Sparkline, StackedBars } from "./charts";
import { RunnerPoolPanel } from "./RunnerPoolPanel";
import { AssistantProvidersPanel } from "./AssistantProvidersPanel";
import { ExecutionArchivePanel } from "./ExecutionArchivePanel";
import { UsersPanel } from "./UsersPanel";
import { AuditLogsPanel } from "./AuditLogsPanel";
import { FailureCategoriesPanel } from "./FailureCategoriesPanel";
import { SpecSourcesPanel } from "./SpecSourcesPanel";

type GlobalPage = "dashboard" | "projects" | "system";

const PAGE_SIZES = [10, 20, 50, 100];

/* 榜单指标（2026-09-11 用户增补）：默认失败量；三个覆盖率维同列同榜，切换只换排序。
 * passRate 不进榜——通过率与失败量是同一份数据的正反面，榜会完全同构。 */
const BOARD_METRICS: { value: StatsProjectMetric; order: "asc" | "desc" }[] = [
  { value: "failed", order: "desc" },
  { value: "coverage", order: "asc" },
  { value: "automation", order: "asc" },
  { value: "attribution", order: "asc" },
];

/**
 * 归因分布环形的分类色：与项目层统计页（Trends.tsx）同一套纪律——归因分类是
 * **分类**不是**语义**，七类各配一个色相会把面板变成调色盘。已归因各片走强调色
 * 明度阶梯，未归因是中性的 line 灰。复制而不是从 Trends 导出：那是一段排版常量，
 * 两处各自演化比跨页耦合一个色数组便宜（哪天真要改，grep 这个注释能找到两处）。
 */
const ATTRIBUTION_COLORS = [
  "var(--accent)",
  "color-mix(in oklab, var(--accent) 68%, var(--surface))",
  "color-mix(in oklab, var(--accent) 45%, var(--surface))",
  "color-mix(in oklab, var(--accent) 28%, var(--surface))",
  "var(--ink-3)",
  "color-mix(in oklab, var(--ink-3) 55%, var(--surface))",
  "var(--line-strong)",
];

export function GlobalApp({ page, themePreference, onThemeChange }: { page: GlobalPage; themePreference: ModePreference; onThemeChange: (mode: ModePreference) => void }) {
  useRecordLastPage();
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const nav: [GlobalPage, string, LucideIcon][] = [["dashboard", t("nav.dashboard"), LayoutDashboard], ["projects", t("nav.projects"), Folder], ["system", t("nav.system"), Settings]];

  /* 顶层导航壳（2026-09-10）：全局层只有三个页面，侧栏在这里只会烧掉 210px 宽度
     却给不了分组价值（分组真正干活的地方是项目壳的 15 项导航）。导航移进 topbar，
     与 ≤940px 断点下侧栏溶解成的顶栏模式同构。三区布局（第二轮走查反馈）：
     lockup 左、导航居中（flex:1 吃满中段，不贴 logo）、退出右缘。data-topnav
     让壳 grid 收成单列（见 design-system.css 的 [data-topnav] 块）。 */
  return <div className="console" data-topnav="">
    <div className="frame">
      <header className="topbar">
        <div className="lockup"><span className="lockup-mark mono">AT</span><span className="lockup-name">{t("app.name")}</span></div>
        <nav className="topbar-nav" aria-label={t("nav.global")}>
          {nav.map(([key, label, Icon]) => (
            <button key={key} className={`nav-item${page === key ? " is-active" : ""}`} aria-current={page === key ? "page" : undefined} onClick={() => navigate(`/${key}`)}>
              <Icon size={14} />{label}
            </button>
          ))}
        </nav>
        {/* 顶栏右缘不再是账号区（P12-2 修订 2026-09-16：个人中心 / 登出移进站内
            助手的抽屉头，与通知/换形象/主题/语言同排）。留下的只有助手入口槽位
            ——AssistantDock 的头像按钮 portal 进来（未读徽标也在这）。 */}
        <div className="topbar-actions">
          <ThemeQuickSwitch />
          <span id="assistant-topbar-slot" className="assistant-topbar-slot" />
        </div>
      </header>
      <main className="content">
        {/* 页面卡片（第四轮走查：内容与顶栏要明确分层）：surface 底 + 边框把
            「这是页面内容」圈出来，与 topbar（同 surface 但有 border-bottom 分界）
            和 --bg 页底构成三层。卡片即全宽——不再有居中窄列。 */}
        <div className="page-card">
          {page === "dashboard" && <DashboardPage />}
          {page === "projects" && <ProjectsPage />}
          {page === "system" && <SystemPage themePreference={themePreference} onThemeChange={onThemeChange} language={i18n.language === "en" ? "en" : "zh-CN"} />}
          {/* 个人中心（P13-1）：原全局层 `/me` 页整体并入站内助手抽屉的 me 视图，
              路由删除——这里不再有 me 分支（入口在助手头像旁的「个人中心」钮）。 */}
        </div>
      </main>
    </div>
  </div>;
}

/**
 * 数据看板 = 全局统计页（P8-6，边界 18：加了趋势图之后不再开第二个统计页）。
 * 2026-09-10 验收五轮①②⑥改版，四段自上而下：
 *
 * 1. **项目筛选**（②）：`?project=` 进地址栏；「全部项目」= 全局聚合，选定项目 =
 *    下面所有读数与趋势图都钉在该项目上（`/stats/*` 带 projectIds 复用同一组口径）。
 *    选定项目时跨项目的 Top 10 榜没有意义，整段收起，换「进入项目数据统计」入口。
 * 2. **读数区两行**：执行面（执行量/通过率/失败量 + 接口覆盖率/自动化覆盖率/归因
 *    覆盖率，2026-09-10 验收六轮①补回——前两个带分子分母，归因未归因余量单列一格）
 *    + 资产面六卡（接口总量 + sparkline / 平台用例 / 流程 / 套件 / 仓库用例 / 文本
 *    用例总量）。全部来自 `/stats/overview`（days=30）。
 * 3. **趋势三张图**（⑥：「概览没办法整体看出具体情况」——通过率折线 + 执行量堆叠柱
 *    + 耗时分位，与项目层数据统计页同一套图表底座；选定项目时点桶可下钻，语义与
 *    项目页一致：父执行记录大类 + 桶时间窗，不预置 status/kind——「展示全部」）。
 * 3b. **失败归因分布**（2026-09-10 用户增补）：环形 + 覆盖率纪律行，与项目层统计页
 *    同一份 /stats/failures；看板口径写死 30d + 全部来源，来源筛选归统计页深挖。
 * 4. **项目 Top 10 反向榜**（只「全部项目」时）：默认按失败量降序「最差在前」，
 *    2026-09-11 用户增补指标切换（接口覆盖率/自动化覆盖率/归因覆盖率，升序最低
 *    在前）。归因覆盖率列保留。榜的关键字检索仍撤着——找项目归项目管理页，榜的
 *    职责是「最差在前」不是「找得到」。
 */
function DashboardPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  /* 手动刷新（边界 16）：统计是聚合读，进入拉一次 + 手动刷新，不接 SSE。 */
  const [revision, setRevision] = useState(0);

  /* 项目筛选（②）：选项就是可见项目集（后端按成员过滤，与管理页同源）。选了项目但
     清单未到时不发统计请求——一个不可见/拼错的 id 会 403，等一拍比闪一次错误态好。 */
  const projectParam = searchParams.get("project") ?? "";
  const [projectOptions, setProjectOptions] = useState<ProjectMetric[]>();
  const project = projectOptions?.find((each) => each.id === projectParam);
  const filtered = Boolean(project);
  const scopeReady = !projectParam || projectOptions !== undefined;

  const [overview, setOverview] = useState<StatsOverview>();
  const [overviewState, setOverviewState] = useState<"loading" | "timeout" | "error">();
  const [buckets, setBuckets] = useState<StatsTrendBucket[]>();
  const [trendState, setTrendState] = useState<"loading" | "timeout" | "error">();
  const [endpointSpark, setEndpointSpark] = useState<number[]>();
  const [projects, setProjects] = useState<StatsProjectRow[]>();
  const [projectsState, setProjectsState] = useState<"loading" | "timeout" | "error">();
  /* 榜单排序指标（2026-09-11 用户增补）：进地址栏与 page/project 同款约定，切指标
     刷新出来的榜可分享。默认失败量（原形态）。 */
  const boardMetricParam = searchParams.get("boardMetric") ?? "failed";
  const boardMetric = BOARD_METRICS.some((each) => each.value === boardMetricParam) ? (boardMetricParam as StatsProjectMetric) : "failed";
  const boardOrder = BOARD_METRICS.find((each) => each.value === boardMetric)?.order ?? "desc";
  /* 失败归因分布（2026-09-10 用户增补）：与项目层统计页同一份 /stats/failures——
     看板窗口恒 30d、不筛来源（human/mcp 的来源筛是统计页深挖位）。 */
  const [failures, setFailures] = useState<StatsFailures>();
  const [failuresState, setFailuresState] = useState<"loading" | "timeout" | "error">();

  useEffect(() => {
    let alive = true;
    void api.projectList({ page: 1, pageSize: 100 })
      .then((result) => { if (alive) setProjectOptions(result.items); })
      .catch(() => { if (alive) setProjectOptions([]); });
    return () => { alive = false; };
  }, []);

  /* 看板固定 30d 窗口（边界 17）：90d/180d 深挖归项目层「数据统计」页。读数与趋势取
     `all` 口径（平台 + 仓库一起算）——看板是盘点页，静默漏掉仓库 CI 会与「全局」自相
     矛盾；混合口径的说明由 trendNote / passRateTip.all 承担。 */
  useEffect(() => {
    if (!scopeReady) return;
    let alive = true;
    setOverview(undefined); setOverviewState("loading");
    void api.statsOverview({ days: 30, scope: "all", ...(project ? { projectIds: [project.id] } : {}) })
      .then((result) => { if (alive) { setOverview(result); setOverviewState(undefined); } })
      .catch((error) => { if (alive) setOverviewState(isStatsTimeoutError(error) ? "timeout" : "error"); });
    return () => { alive = false; };
  }, [scopeReady, project, revision]);

  /* 趋势三张图（⑥）：一次 execution_trend 拉全——三张图共享同一份桶，分三次请求只会
     得到三份相同的数据。独立于 overview 到达——图缺席不该挡住读数，反之亦然。 */
  useEffect(() => {
    if (!scopeReady) return;
    let alive = true;
    setBuckets(undefined); setTrendState("loading");
    void api.statsTrend({ days: 30, scope: "all", ...(project ? { projectIds: [project.id] } : {}) })
      .then((result) => {
        if (alive) {
          if (result.metric === "execution_trend") setBuckets(result.buckets);
          setTrendState(undefined);
        }
      })
      .catch((error) => { if (alive) setTrendState(isStatsTimeoutError(error) ? "timeout" : "error"); });
    return () => { alive = false; };
  }, [scopeReady, project, revision]);

  /* 接口总量 30 天日增形状（asset_trend）：资产面没有下面的图，sparkline 还是它唯一的
     走势位。缺席退成空图，不报错盖住读数。 */
  useEffect(() => {
    if (!scopeReady) return;
    let alive = true;
    setEndpointSpark(undefined);
    void api.statsTrend({ days: 30, metric: "asset_trend", ...(project ? { projectIds: [project.id] } : {}) })
      .then((result) => { if (alive && result.metric === "asset_trend") setEndpointSpark(result.buckets.map((bucket) => bucket.endpoints)); })
      .catch(() => { /* sparkline 缺席不是页面的失败。 */ });
    return () => { alive = false; };
  }, [scopeReady, project, revision]);

  /* Top 10 反向榜：只在「全部项目」时存在（②：筛了项目还看跨项目榜是自相矛盾）。
     默认 failed 降序；覆盖率类指标升序（最低在前 = 最差在前）。同轮把榜的关键字
     检索一并撤了（用户复验：「搜索框没用了」——找项目去项目管理页搜，榜的职责
     是「最差在前」不是「找得到」，一个只服务于榜的搜索框读不出作用）。 */
  useEffect(() => {
    if (filtered || !scopeReady) return;
    let alive = true;
    setProjects(undefined); setProjectsState("loading");
    void api.statsProjects({ days: 30, metric: boardMetric, order: boardOrder, limit: 10, scope: "all" })
      .then((result) => { if (alive) { setProjects(result.projects); setProjectsState(undefined); } })
      .catch((error) => { if (alive) setProjectsState(isStatsTimeoutError(error) ? "timeout" : "error"); });
    return () => { alive = false; };
  }, [filtered, scopeReady, boardMetric, boardOrder, revision]);

  /* 归因分布：无论筛没筛项目都存在（「这个项目/全平台的失败都归到哪些类」两种问法
     都成立）。只取分布段——TopN 榜是统计页的深挖位，看板已有自己的项目榜。 */
  useEffect(() => {
    if (!scopeReady) return;
    let alive = true;
    setFailures(undefined); setFailuresState("loading");
    void api.statsFailures({ days: 30, ...(project ? { projectIds: [project.id] } : {}) })
      .then((result) => { if (alive) { setFailures(result); setFailuresState(undefined); } })
      .catch((error) => { if (alive) setFailuresState(isStatsTimeoutError(error) ? "timeout" : "error"); });
    return () => { alive = false; };
  }, [scopeReady, project, revision]);

  /**
   * 趋势桶下钻（只在选定项目时接线）：与项目层统计页 drillBucket 同一语义——落「父
   * 执行记录」大类 + 桶时间窗，**不预置 status、不预设 kind**（「全部项目」时没有
   * 可去的单项目列表，图不给点；30d 窗口恒为天桶，步长写死 24h）。
   */
  function drillBucket(index: number) {
    if (!project || !buckets?.length) return;
    const from = buckets[index];
    if (!from || from.total === 0) return;
    const to = new Date(new Date(from.bucket).getTime() + 24 * 3_600_000).toISOString();
    navigate(`/projects/${project.id}/reports?type=parent&from=${encodeURIComponent(from.bucket)}&to=${encodeURIComponent(to)}`);
  }

  /**
   * ── 读数下钻（2026-09-10，「选了项目时期望点数据进项目内」）──
   *
   * 只在选定项目时接线（`filtered`）：全部项目时没有单项目落点，与趋势图同判不给点。
   * 三条纪律沿项目层统计页（P8-6 验收三轮「下钻不预置结论」+ 归因片判例）：
   * - 执行量/通过率分边/归因分边 → 父执行记录 + 30d 时间窗；不预置 kind；
   * - 失败量/通过率的失败边 → `status=failed`——数字语义本身就是失败（同归因片）；
   * - 通过率的成功边 → `status=success`（「点 92.7% 的分子」就是问通过了哪些）。
   * 时间窗 = 当前 30d 窗（可清除 chip 呈现，不静默缩窄）。
   */
  function reportUrl(status?: string): string {
    if (!project) return "";
    const from = new Date(Date.now() - 30 * 86_400_000).toISOString();
    const to = new Date().toISOString();
    const query = [
      "type=parent",
      ...(status ? [`status=${status}`] : []),
      `from=${encodeURIComponent(from)}`,
      `to=${encodeURIComponent(to)}`,
    ];
    return `/projects/${project.id}/reports?${query.join("&")}`;
  }

  /** 分边下钻面板（悬浮弹出）：通过率「通过 x / 失败 x」两边各带 status。 */
  const passRateDrill = filtered && project ? {
    sides: [
      { label: t("dashboard.drillPassed", { count: overview?.executions.successCount ?? 0 }), onClick: () => navigate(reportUrl("success")) },
      { label: t("dashboard.drillFailed", { count: overview?.executions.failedCount ?? 0 }), onClick: () => navigate(reportUrl("failed")) },
    ],
    note: t("trends.passRateTip.all"),
  } : undefined;
  const attributionDrill = filtered && project && overview ? {
    sides: [
      { label: t("dashboard.drillAttributed", { count: overview.attribution.attributed }), onClick: () => navigate(`/projects/${project.id}/suite-reports?attribution=__attributed__`) },
      { label: t("dashboard.drillUnattributed", { count: overview.attribution.unattributed }), onClick: () => navigate(`/projects/${project.id}/suite-reports?attribution=__unattributed__`) },
    ],
    note: t("trends.attributionTip"),
  } : undefined;
  /** 三个覆盖率读数的分边面板（「已覆盖 x / 未覆盖 x」的两侧各自可点）。 */
  const coverageDrill = filtered && project && overview ? {
    sides: [
      { label: t("dashboard.drillCovered", { count: overview.assets.coveredEndpointTotal }), onClick: () => navigate(`/projects/${project.id}/endpoints?coverage=covered`) },
      { label: t("dashboard.drillUncovered", { count: overview.assets.endpointTotal - overview.assets.coveredEndpointTotal }), onClick: () => navigate(`/projects/${project.id}/endpoints?coverage=uncovered`) },
    ],
    note: t("dashboard.coverageFractionTip", { covered: overview.assets.coveredEndpointTotal, total: overview.assets.endpointTotal }),
  } : undefined;
  const automationDrill = filtered && project && overview ? {
    sides: [
      { label: t("dashboard.drillAutomated", { count: overview.assets.specAutomatedTotal }), onClick: () => navigate(`/projects/${project.id}/spec-cases?status=reviewed&automation=yes`) },
      { label: t("dashboard.drillUnautomated", { count: overview.assets.specReviewedTotal - overview.assets.specAutomatedTotal }), onClick: () => navigate(`/projects/${project.id}/spec-cases?status=reviewed&automation=no`) },
    ],
    note: t("dashboard.automationFractionTip", { automated: overview.assets.specAutomatedTotal, total: overview.assets.specReviewedTotal }),
  } : undefined;

  const deltaTip = t("trends.deltaTip");
  const settled = (buckets ?? []).filter((bucket) => bucket.total > 0);
  return <>
    <div className="page-card-toolbar">
    <div className="page-head">
      <div><h1>{t("dashboard.title")} <HelpTip text={t("dashboard.trendNote")} /></h1></div>
      <div className="topbar-actions">
        <Select
          value={project?.id}
          onChange={(id) => setSearchParams((current) => {
            if (id) current.set("project", id); else current.delete("project");
            return current;
          }, { replace: true })}
          placeholder={t("dashboard.projectFilterAll")}
          allowClear
          showSearch
          optionFilterProp="label"
          options={(projectOptions ?? []).map((each) => ({ value: each.id, label: each.name }))}
          style={{ width: 210 }}
        />
        {filtered && project && <button className="btn" onClick={() => navigate(`/projects/${project.id}/trends`)}>{t("dashboard.enterTrends")}</button>}
        <button className="btn" onClick={() => setRevision((current) => current + 1)}><RefreshCw size={13} />{t("trends.refresh")}</button>
      </div>
    </div>
    </div>

    <div className="page-card-body">
    {overviewState === "timeout" && <Empty title={t("trends.timeoutTitle")} hint={t("trends.timeoutHint")} action={<button className="btn" onClick={() => setRevision((current) => current + 1)}>{t("trends.refresh")}</button>} />}
    {overviewState === "error" && <p className="form-error">{t("dashboard.loadFailed")}</p>}
    {overviewState === "loading" && <p className="muted">{t("common.loading")}</p>}

    {overview && <>
      <div className="stats-section-label">执行健康 · 近 30 天</div>
      <div className="readouts">
        <Readout
          label={t("trends.readoutExecutions")}
          value={overview.executions.total}
          icon={<Activity size={13} />}
          onClick={filtered ? () => navigate(reportUrl()) : undefined}
          extra={<Delta value={overview.delta.executions} tip={deltaTip} />}
        />
        <Readout
          label={t("dashboard.passRate")}
          value={overview.executions.passRate === null ? "—" : overview.executions.passRate.toFixed(1)}
          unit={overview.executions.passRate === null ? undefined : "%"}
          tone={overview.executions.passRate !== null ? (overview.executions.passRate >= 85 ? "pass" : overview.executions.passRate < 60 ? "fail" : undefined) : undefined}
          progress={overview.executions.passRate}
          icon={<CheckCircle2 size={13} />}
          tip={t("trends.passRateTip.all")}
          drill={passRateDrill}
          extra={<Delta value={overview.delta.passRate} kind="pp" goodWhenUp tip={deltaTip} />}
        />
        <Readout
          label={t("trends.readoutFailed")}
          value={overview.executions.failedCount}
          tone={overview.executions.failedCount > 0 ? "fail" : undefined}
          icon={<ShieldAlert size={13} />}
          onClick={filtered ? () => navigate(reportUrl("failed")) : undefined}
          extra={<Delta value={overview.delta.failed} goodWhenUp={false} tip={deltaTip} />}
        />
        <Readout
          label={t("dashboard.coverageRate")}
          value={overview.assets.coverageRate === null ? "—" : overview.assets.coverageRate.toFixed(1)}
          unit={overview.assets.coverageRate === null ? undefined : "%"}
          progress={overview.assets.coverageRate}
          icon={<Target size={13} />}
          tip={t("dashboard.coverageFractionTip", { covered: overview.assets.coveredEndpointTotal, total: overview.assets.endpointTotal })}
          drill={coverageDrill}
          extra={<span className="delta">{overview.assets.coveredEndpointTotal}/{overview.assets.endpointTotal}</span>}
        />
        <Readout
          label={t("dashboard.automationRate")}
          value={overview.assets.automationRate === null ? "—" : overview.assets.automationRate.toFixed(1)}
          unit={overview.assets.automationRate === null ? undefined : "%"}
          progress={overview.assets.automationRate}
          tip={t("dashboard.automationFractionTip", { automated: overview.assets.specAutomatedTotal, total: overview.assets.specReviewedTotal })}
          drill={automationDrill}
          extra={<span className="delta">{overview.assets.specAutomatedTotal}/{overview.assets.specReviewedTotal}</span>}
        />
        <Readout
          label={t("trends.readoutAttribution")}
          value={overview.attribution.coverageRate === null ? "—" : overview.attribution.coverageRate.toFixed(1)}
          unit={overview.attribution.coverageRate === null ? undefined : "%"}
          progress={overview.attribution.coverageRate}
          tip={t("trends.attributionTip")}
          drill={attributionDrill}
          extra={overview.attribution.failedTargets > 0
            ? <span className="delta">{overview.attribution.attributed}/{overview.attribution.failedTargets}</span>
            : undefined}
        />
      </div>

      <div className="stats-section-label">测试资产存量</div>
      <div className="readouts">
        <Readout
          label={t("dashboard.assetEndpointTotal")}
          value={overview.assets.endpointTotal}
          icon={<Plug size={13} />}
          onClick={filtered ? () => navigate(`/projects/${project!.id}/endpoints`) : undefined}
          extra={endpointSpark && <Sparkline values={endpointSpark} ariaLabel={t("dashboard.endpointSparkline")} />}
        />
        <Readout label={t("dashboard.assetCaseTotal")} value={overview.assets.caseTotal} icon={<ListChecks size={13} />} onClick={filtered ? () => navigate(`/projects/${project!.id}/endpoints?coverage=covered`) : undefined} />
        <Readout label={t("dashboard.assetFlowTotal")} value={overview.assets.flowTotal} icon={<Workflow size={13} />} onClick={filtered ? () => navigate(`/projects/${project!.id}/flows`) : undefined} />
        <Readout label={t("dashboard.assetSuiteTotal")} value={overview.assets.suiteTotal} icon={<Layers size={13} />} onClick={filtered ? () => navigate(`/projects/${project!.id}/suites`) : undefined} />
        <Readout label={t("dashboard.assetRepoCaseTotal")} value={overview.assets.repoCaseTotal} icon={<FolderGit2 size={13} />} onClick={filtered ? () => navigate(`/projects/${project!.id}/repo/tree`) : undefined} />
        <Readout label={t("dashboard.assetSpecTotal")} value={overview.assets.specCaseTotal} icon={<FileText size={13} />} onClick={filtered ? () => navigate(`/projects/${project!.id}/spec-cases`) : undefined} />
      </div>
    </>}

    {/* ── 趋势与归因 2×2 Bento 网格 ── */}
    {trendState === "timeout" && <Empty title={t("trends.timeoutTitle")} hint={t("trends.timeoutHint")} />}
    {trendState === "error" && <p className="form-error">{t("dashboard.loadFailed")}</p>}
    {trendState === "loading" && <p className="muted">{t("common.loading")}</p>}
    <div className="chart-bento">
      {buckets && <>
        <section className="panel">
          <div className="panel-head">
            <strong>{t("trends.passRateTitle")}{filtered && <HelpTip text={t("dashboard.trendDrillNote")} />}</strong>
            <ul className="chart-legend">
              <li><span className="chart-key" style={{ background: "var(--pass)" }} />{t("suiteReports.passRate")}</li>
            </ul>
          </div>
          <div className="panel-body">
            {settled.length
              ? <LineChart
                  buckets={buckets.map((bucket) => bucket.bucket)}
                  series={[{ values: buckets.map((bucket) => bucket.passRate), color: "var(--pass)", width: 1.8 }]}
                  labels={[t("suiteReports.passRate")]}
                  yMax={100}
                  yFormat={(value) => `${value}%`}
                  hourly={false}
                  yTicks={[0, 50, 100]}
                  onBucketClick={filtered ? drillBucket : undefined}
                  ariaLabel={t("trends.passRateTitle")}
                />
              : <p className="form-note">{t("trends.noData")}</p>}
          </div>
        </section>

        <section className="panel">
          <div className="panel-head"><strong>{t("trends.volumeTitle")}</strong>
            <ul className="chart-legend">
              <li><span className="chart-key" style={{ background: "var(--pass)" }} />{t("status.pass")}</li>
              <li><span className="chart-key" style={{ background: "var(--fail)" }} />{t("status.fail")}</li>
            </ul>
          </div>
          <div className="panel-body">
            <StackedBars
              buckets={buckets.map((bucket) => ({
                bucket: bucket.bucket,
                values: [bucket.successCount, bucket.failedCount],
                total: bucket.total,
              }))}
              layers={[{ color: "var(--pass)" }, { color: "var(--fail)" }]}
              labels={[t("status.pass"), t("status.fail")]}
              hourly={false}
              hourlyLabels={(count) => count <= 10}
              onBucketClick={filtered ? drillBucket : undefined}
              ariaLabel={t("trends.volumeTitle")}
            />
          </div>
        </section>

        <section className="panel">
          <div className="panel-head"><strong>{t("trends.durationTitle")}</strong>
            <ul className="chart-legend">
              <li><span className="chart-key chart-key-line" style={{ background: "var(--ink)" }} />{t("trends.p50")}</li>
              <li><span className="chart-key chart-key-line" style={{ background: "var(--ink-2)" }} />{t("trends.p90")}</li>
              <li><span className="chart-key chart-key-line" style={{ background: "var(--ink-3)" }} />{t("trends.p99")}</li>
            </ul>
          </div>
          <div className="panel-body">
            {settled.some((bucket) => bucket.p50 !== null)
              ? <LineChart
                  buckets={buckets.map((bucket) => bucket.bucket)}
                  series={[
                    { values: buckets.map((bucket) => bucket.p50), color: "var(--ink)", width: 1.8 },
                    { values: buckets.map((bucket) => bucket.p90), color: "var(--ink-2)" },
                    { values: buckets.map((bucket) => bucket.p99), color: "var(--ink-3)", dash: "4 3" },
                  ]}
                  labels={[t("trends.p50"), t("trends.p90"), t("trends.p99")]}
                  yMax={Math.max(1, ...buckets.map((bucket) => bucket.p99 ?? 0))}
                  yFormat={(value) => (value >= 1000 ? `${(value / 1000).toFixed(0)}s` : `${Math.round(value)}ms`)}
                  hourly={false}
                  yTicks={[0, Math.round(Math.max(1, ...buckets.map((bucket) => bucket.p99 ?? 0)) / 2), Math.round(Math.max(1, ...buckets.map((bucket) => bucket.p99 ?? 0)))]}
                  onBucketClick={filtered ? drillBucket : undefined}
                  ariaLabel={t("trends.durationTitle")}
                />
              : <p className="form-note">{t("trends.noData")}</p>}
          </div>
        </section>
      </>}

      <section className="panel">
        <div className="panel-head"><strong>{t("trends.attributionTitle")}</strong></div>
        <div className="panel-body">
          {failuresState === "timeout" && <Empty title={t("trends.timeoutTitle")} hint={t("trends.timeoutHint")} />}
          {failuresState === "error" && <p className="form-error">{t("dashboard.loadFailed")}</p>}
          {failuresState === "loading" && <p className="muted">{t("common.loading")}</p>}
          {failures && (() => {
            const segments = [
              ...failures.attribution.distribution.map((entry, index) => ({
                code: entry.code,
                label: entry.name,
                value: entry.count,
                color: ATTRIBUTION_COLORS[index % ATTRIBUTION_COLORS.length],
              })),
              ...(failures.attribution.unattributed > 0
                ? [{ code: "__unattributed__", label: t("dashboard.attributionUnattributed"), value: failures.attribution.unattributed, color: "var(--line)" }]
                : []),
            ];
            if (!segments.length) return <p className="form-note">{t("trends.noFailures")}</p>;
            return <>
              <Donut
                centerLabel={t("trends.summaryFailed")}
                segments={segments}
                onSliceClick={project ? (index) => navigate(`/projects/${project.id}/suite-reports?attribution=${encodeURIComponent(segments[index].code)}`) : undefined}
              />
              {failures.attribution.failedTargets > 0 && <p className="form-note">
                {t("trends.attributionLine", {
                  attributed: failures.attribution.attributed,
                  failed: failures.attribution.failedTargets,
                  unattributed: failures.attribution.unattributed,
                  rate: failures.attribution.coverageRate === null ? "—" : `${failures.attribution.coverageRate.toFixed(1)}%`,
                })}
              </p>}
            </>;
          })()}
        </div>
      </section>
    </div>

    {/* ── Top 10 反向榜 ── */}
    {!filtered && <section className="panel">
      <div className="panel-head">
        <strong>{t("dashboard.projectTable")} <HelpTip text={t("dashboard.boardModeHint")} /></strong>
        <div className="segmented" role="tablist" aria-label={t("dashboard.boardMetric")}>
          {BOARD_METRICS.map((each) => (
            <button
              key={each.value}
              role="tab"
              aria-selected={boardMetric === each.value}
              className={`segmented-item${boardMetric === each.value ? " is-active" : ""}`}
              onClick={() => setSearchParams((current) => {
                if (each.value === "failed") current.delete("boardMetric");
                else current.set("boardMetric", each.value);
                return current;
              }, { replace: true })}
            >{t(`dashboard.boardMetric.${each.value}`)}</button>
          ))}
        </div>
      </div>
      <div className="panel-body">
        {projectsState === "timeout" && <Empty title={t("trends.timeoutTitle")} hint={t("trends.timeoutHint")} />}
        {projectsState === "error" && <p className="form-error">{t("dashboard.loadFailed")}</p>}
        {projectsState === "loading" && <p className="muted">{t("common.loading")}</p>}
        {projects && (projects.length
          ? <div className="table-scroll"><table className="grid grid-board">
              <colgroup>
                <col style={{ width: "24%" }} />
                <col span={7} />
                <col style={{ width: 132 }} />
              </colgroup>
              <thead><tr>
                <th>{t("dashboard.projects")}</th>
                <th className="col-num">{t("dashboard.endpoints")}</th>
                <th className="col-num">{t("dashboard.metric.coverage")}</th>
                <th className="col-num">{t("dashboard.metric.automation")}</th>
                <th className="col-num">{t("dashboard.executions")}</th>
                <th className="col-num">{t("dashboard.metric.passRate")}</th>
                <th className="col-num">{t("dashboard.metric.failed")}</th>
                <th className="col-num">{t("trends.readoutAttribution")}</th>
                <th />
              </tr></thead>
              <tbody>{projects.map((projectRow, idx) => <tr key={projectRow.id} data-clickable="" onClick={() => navigate(`/projects/${projectRow.id}/trends`)}>
                <td className="truncate">
                  <div className="board-project-cell">
                    <span className="board-rank" data-top={idx < 3 ? "true" : undefined}>{idx + 1}</span>
                    <strong className="truncate">{projectRow.name}</strong>
                  </div>
                </td>
                <td className="col-num mono">{projectRow.coveredEndpointCount}/{projectRow.endpointCount}</td>
                <td className="col-num mono">
                  {projectRow.coverageRate === null ? "—" : (
                    <span className="board-rate-wrap">
                      <span>{projectRow.coverageRate.toFixed(1)}%</span>
                      <span className="board-mini-bar"><span style={{ width: `${Math.min(100, projectRow.coverageRate)}%` }} /></span>
                    </span>
                  )}
                </td>
                <td className="col-num mono">{projectRow.automationRate === null ? "—" : `${projectRow.automationRate.toFixed(1)}%`}</td>
                <td className="col-num mono">{projectRow.executionCount}</td>
                <td className="col-num mono">
                  {projectRow.passRate === null ? "—" : (
                    <span className="board-rate-wrap">
                      <span>{projectRow.passRate.toFixed(1)}%</span>
                      <span className="board-mini-bar"><span data-tone={projectRow.passRate >= 85 ? "pass" : projectRow.passRate < 60 ? "fail" : undefined} style={{ width: `${Math.min(100, projectRow.passRate)}%` }} /></span>
                    </span>
                  )}
                </td>
                <td className="col-num mono" style={projectRow.failedCount > 0 ? { color: "var(--fail)", fontWeight: 500 } : undefined}>{projectRow.failedCount}</td>
                <td className="col-num mono">{projectRow.attributionFailed === 0 ? "—" : projectRow.attributionRate === null ? "—" : `${projectRow.attributionRate.toFixed(1)}%`}</td>
                <td className="board-action-cell"><button className="btn" onClick={(event) => { event.stopPropagation(); navigate(`/projects/${projectRow.id}/trends`); }}>{t("dashboard.enterProject")}</button></td>
              </tr>)}</tbody>
            </table></div>
          : <Empty title={t("dashboard.noProjectsTitle")} hint={t("dashboard.emptyHint")} />)}
      </div>
    </section>}
    </div>
  </>;
}

function ProjectsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [keyword, setKeyword] = useState(searchParams.get("keyword") ?? "");
  const debouncedKeyword = useDebounced(keyword);
  /* 页码进地址栏（与接口列表同款约定）：一页筛好的清单要能贴给别人。`|| 1` / `|| 20`
     兜住 NaN（`?page=abc`）：不兜的话 NaN 会原样发给后端，落进 LIMIT/OFFSET 让整条
     查询炸掉。pageSize 同时按后端同款上限收紧。 */
  const page = Math.max(1, Number(searchParams.get("page") ?? 1) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(searchParams.get("pageSize") ?? 10) || 10));
  const [projects, setProjects] = useState<ProjectMetric[]>([]);
  const [total, setTotal] = useState(0);
  /* 初值 true：首帧取数尚未发出，false 会让有数据的列表先闪一帧空态（P10-7）。 */
  const [loading, setLoading] = useState(true);
  const [projectDialog, setProjectDialog] = useState<"create" | "edit">();
  const [editing, setEditing] = useState<ProjectMetric>();
  const [form] = Form.useForm();

  function patchParams(next: Record<string, string | undefined>) {
    setSearchParams((current) => {
      for (const [key, value] of Object.entries(next)) {
        if (value === undefined || value === "") current.delete(key);
        else current.set(key, value);
      }
      return current;
    }, { replace: true });
  }

  async function load() {
    setLoading(true);
    /* Archiving is not a product concept, so every project is always listed. */
    try {
      const result = await api.projectList({ keyword: debouncedKeyword, page, pageSize });
      /* 删掉本页最后一张卡后自动退一页，而不是停在一张空卡片墙上。 */
      if (!result.items.length && result.total > 0 && page > 1) {
        patchParams({ page: page - 1 === 1 ? undefined : String(page - 1) });
        return;
      }
      setProjects(result.items);
      setTotal(result.total);
    }
    catch { message.error(t("projects.loadFailed")); }
    finally { setLoading(false); }
  }

  useEffect(() => {
    /* keyword 走合并而不是整体替换：整体替换会把 page/pageSize 一并抹掉，翻着页搜字的人
       会被甩回第一页以外的状态丢失。 */
    setSearchParams((current) => {
      if (debouncedKeyword) current.set("keyword", debouncedKeyword); else current.delete("keyword");
      return current;
    }, { replace: true });
    void load();
  }, [debouncedKeyword, page, pageSize]); // eslint-disable-line react-hooks/exhaustive-deps

  function openCreate() { setEditing(undefined); form.resetFields(); setProjectDialog("create"); }
  function openEdit(project: ProjectMetric) { setEditing(project); form.setFieldsValue(project); setProjectDialog("edit"); }
  async function save() {
    const values = await form.validateFields();
    if (editing) { await api.updateProject(editing.id, values); message.success(t("projects.updated")); }
    else { await api.createProject(values.name, values.description ?? ""); message.success(t("projects.created")); }
    setProjectDialog(undefined); await load();
  }
  function remove(project: ProjectMetric) { Modal.confirm({ title: t("projects.deleteTitle", { name: project.name }), content: t("projects.deleteHint"), okText: t("action.delete"), okButtonProps: { danger: true }, onOk: async () => { await api.deleteProject(project.id); await load(); } }); }

  function projectMonogram(name: string) {
    const clean = name.trim();
    if (!clean) return "PJ";
    const ascii = clean.match(/[A-Za-z0-9]+/g);
    if (ascii && ascii.join("").length >= 2) {
      return (ascii.length >= 2 ? ascii[0][0] + ascii[1][0] : ascii[0].slice(0, 2)).toUpperCase();
    }
    return clean.slice(0, 2).toUpperCase();
  }

  function projectHue(id: string) {
    let h = 0;
    for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
    return h % 6;
  }

  return <>
    <div className="page-card-toolbar">
    <div className="page-head">
      <div><h1>{t("projects.title")}</h1></div>
      <button className="btn btn-primary" onClick={openCreate}><Plus size={14} />{t("action.createProject")}</button>
    </div>
    <div className="filter-bar" style={{ marginBottom: 0 }}>
      <input className="input" value={keyword} onChange={(event) => { setKeyword(event.target.value); patchParams({ page: undefined }); }} placeholder={t("filter.keyword")} />
      <span className="filter-spacer" />
      <span className="muted mono">{t("projects.totalCount", { count: total })}</span>
    </div>
    </div>

    <div className="page-card-body">
    {loading && <p className="muted">{t("filter.searching")}</p>}
    {projects.length ? (
      <div className="project-grid">
        {projects.map((project) => {
          const targetUrl = project.isMember ? `/projects/${project.id}/endpoints` : `/projects/${project.id}/trends`;
          return (
            <article
              className={`project-card${project.isMember ? "" : " project-card-locked"}`}
              data-clickable=""
              key={project.id}
              onClick={() => navigate(targetUrl)}
            >
              <div className="project-head-row">
                <span className="project-avatar" data-hue={projectHue(project.id)}>
                  {projectMonogram(project.name)}
                </span>
                <div className="project-title-col">
                  <div className="project-title-line">
                    <h2 className="truncate">{project.name}</h2>
                    {!project.isMember && <span className="project-lock-tag">{t("projects.notMember")}</span>}
                  </div>
                  <p className="project-desc">{project.description || t("projects.noDescription")}</p>
                </div>
                {project.isMember && (
                  <div className="project-quick-tools" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className="project-icon-btn"
                      title={t("action.edit")}
                      aria-label={t("action.edit")}
                      onClick={() => openEdit(project)}
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      type="button"
                      className="project-icon-btn is-danger"
                      title={t("action.delete")}
                      aria-label={t("action.delete")}
                      onClick={() => remove(project)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                )}
              </div>

              {project.isMember ? (
                <>
                  <dl className="project-metrics-grid">
                    <div className="project-metric-tile"><dt>{t("dashboard.endpoints")}</dt><dd className="mono" data-zero={!project.endpointCount}>{project.endpointCount}</dd></div>
                    <div className="project-metric-tile"><dt>{t("dashboard.testCases")}</dt><dd className="mono" data-zero={!project.caseCount}>{project.caseCount}</dd></div>
                    <div className="project-metric-tile"><dt>{t("dashboard.assetFlowTotal")}</dt><dd className="mono" data-zero={!project.flowCount}>{project.flowCount}</dd></div>
                    <div className="project-metric-tile"><dt>{t("dashboard.assetSuiteTotal")}</dt><dd className="mono" data-zero={!project.suiteCount}>{project.suiteCount}</dd></div>
                    <div className="project-metric-tile"><dt>{t("dashboard.assetSpecTotal")}</dt><dd className="mono" data-zero={!project.specCaseCount}>{project.specCaseCount}</dd></div>
                    <div className="project-metric-tile"><dt>{t("dashboard.assetRepoCaseTotal")}</dt><dd className="mono" data-zero={!project.repoCaseCount}>{project.repoCaseCount}</dd></div>
                    <div className="project-metric-tile"><dt>{t("dashboard.environments")}</dt><dd className="mono" data-zero={!project.environmentCount}>{project.environmentCount}</dd></div>
                    <div className="project-metric-tile"><dt>总资产</dt><dd className="mono" data-zero={!((project.endpointCount ?? 0) + (project.caseCount ?? 0) + (project.flowCount ?? 0) + (project.suiteCount ?? 0))}>{(project.endpointCount ?? 0) + (project.caseCount ?? 0) + (project.flowCount ?? 0) + (project.suiteCount ?? 0)}</dd></div>
                  </dl>
                  <div className="project-card-foot">
                    <span className="project-foot-meta"><Globe size={13} />{project.environmentCount} 个环境</span>
                    <span className="project-enter-link">{t("action.enter")} <ArrowRight size={14} /></span>
                  </div>
                </>
              ) : (
                <div className="project-card-foot">
                  <span className="project-foot-meta">{t("projects.notMember")}</span>
                  <span className="project-enter-link">{t("projects.requestAccess")} <ArrowRight size={14} /></span>
                </div>
              )}
            </article>
          );
        })}
        {!keyword && page === 1 && (
          <button type="button" className="project-create-card" onClick={openCreate}>
            <span className="project-create-icon"><Plus size={18} /></span>
            <span>{t("action.createProject")}</span>
          </button>
        )}
      </div>
    ) : !loading && <Empty title={keyword ? t("projects.emptySearchTitle") : t("projects.emptyTitle")} hint={keyword ? t("projects.emptySearchHint") : t("projects.emptyHint")} action={!keyword ? <button className="btn btn-primary" onClick={openCreate}>{t("action.createProject")}</button> : undefined} />}
    {projects.length > 0 && <div className="pager">
      <Pagination
        current={page}
        pageSize={pageSize}
        total={total}
        pageSizeOptions={PAGE_SIZES}
        showSizeChanger
        onChange={(nextPage, nextSize) => patchParams({ page: nextPage === 1 ? undefined : String(nextPage), pageSize: nextSize === 10 ? undefined : String(nextSize) })}
      />
    </div>}
    </div>

    <Modal title={editing ? t("projects.editTitle") : t("action.createProject")} open={Boolean(projectDialog)} onCancel={() => setProjectDialog(undefined)} onOk={() => void save()} okText={t("action.save")} cancelText={t("action.cancel")}>
      <Form form={form} layout="vertical"><Form.Item name="name" label={t("projects.name")} rules={[{ required: true, message: t("projects.nameRequired") }]}><Input /></Form.Item><Form.Item name="description" label={t("projects.description")}><Input.TextArea rows={4} /></Form.Item></Form>
    </Modal>
  </>;
}

type SystemTab = "preferences" | "users" | "workers" | "runners" | "assistantProviders" | "failureCategories" | "specSources" | "auditLogs" | "executionArchive";

function SystemPage({ themePreference, onThemeChange, language }: { themePreference: ModePreference; onThemeChange: (mode: ModePreference) => void; language: "zh-CN" | "en" }) {
  const { t, i18n } = useTranslation();
  const isAdmin = useAuthStore((state) => state.user?.isSystemAdmin) ?? false;
  const [tab, setTab] = useState<SystemTab>("preferences");
  const [preferences, setPreferences] = useState<Preferences>({ theme: themePreference, language, restoreLastPage: false });

  useEffect(() => {
    void api.preferences().then((value) => {
      const resolvedTheme = normalizeThemeMode(value.theme) ?? themePreference;
      setPreferences({ ...value, theme: resolvedTheme });
      if (normalizeThemeMode(value.theme)) onThemeChange(resolvedTheme);
      if (value.language !== i18n.language) void i18n.changeLanguage(value.language);
    });
  }, []);
  useEffect(() => { setPreferences((current) => (current.theme === themePreference ? current : { ...current, theme: themePreference })); }, [themePreference]);

  async function update(input: Partial<Preferences>) {
    const previous = preferences;
    const next = { ...preferences, ...input };
    setPreferences(next);
    if (input.theme) onThemeChange(input.theme);
    if (input.language) { localStorage.setItem("apitest.language", input.language); await i18n.changeLanguage(input.language); }
    try { setPreferences(await api.updatePreferences(input)); }
    catch {
      setPreferences(previous);
      if (input.theme) onThemeChange(previous.theme);
      if (input.language) { localStorage.setItem("apitest.language", previous.language); await i18n.changeLanguage(previous.language); }
      message.error(t("system.saveFailed"));
    }
  }

  /**
   * 个性设置 is per-user, 执行器 is platform infrastructure — unrelated things
   * that only share a page, which is what tabs are for. The second tab is
   * absent for non-admins rather than disabled: a tab you may never open is
   * just clutter.
   *
   * Runner 池（P4.5-11）是第三个 tab，**紧挨着执行器**：那是最容易被当成重复功能的
   * 一对（8.6）。「执行器」是平台内部的 BullMQ worker，「Runner」是自托管、跑用户仓库
   * 代码的机器；两张表两个概念，所以两个面板并列且各自写明区别，而不是合成一个。
   *
   * 用户与审计（P6-2）排在最前：它是「人」的面板，不是机器的面板，与后三个
   * 基础设施 tab 分属两类读者。非管理员不渲染（边界 6 的 tab 版：藏入口不是禁用）。
   *
   * 归因类型（P8-2）排在 Runner 之后、审计之前：它是「统计口径」的面板——字典数据
   * 而非机器，但读者画像与基础设施 tab 相同（系统管理员），归因统计上线前它先于
   * 审计出现正好构成「数据从哪来 → 谁改了它」的阅读顺序。
   *
   * 助手 provider（P9-3）排在 Runner 与归因类型之间：同是「平台依赖的外部系统」
   * （agent 平台之于助手，如 Runner 之于执行机），读者与处置动作（运维配置）
   * 与 workers/runners 一类。
   *
   * 执行历史归档（P10-2）排在审计之后：它是**数据本身**的存储面板（哪一季还在、
   * 哪一季已脱离、清掉能回收多少），读者与处置动作（清理不可逆的历史分区）属于系统
   * 管理员里最谨慎的那一类，放最后一位。与「执行器」tab 里的「执行分区」表**不是一回事**
   * （那是 P2-8 的网段标签），面板首行会点明。
   */
  const tabs: [SystemTab, string][] = isAdmin
    ? [["preferences", t("system.tabPreferences")], ["users", t("users.title")], ["workers", t("workers.title")], ["runners", t("runners.title")], ["assistantProviders", t("assistantProviders.title")], ["failureCategories", t("failureCategories.title")], ["specSources", t("specSources.title")], ["auditLogs", t("audit.title")], ["executionArchive", t("executionArchive.title")]]
    : [["preferences", t("system.tabPreferences")]];

  return <>
    <div className="page-card-toolbar">
    <div className="page-head"><div><h1>{t("system.title")}</h1></div></div>

    {tabs.length > 1 && <div className="tabs" role="tablist">
      {tabs.map(([key, label]) => (
        <button key={key} role="tab" aria-selected={tab === key} className={`tab${tab === key ? " is-active" : ""}`} onClick={() => setTab(key)}>{label}</button>
      ))}
    </div>}
    </div>

    <div className="page-card-body">
    {tab === "preferences" && <section className="settings-list">
      <SettingRow title={t("system.theme")} hint={t("system.themeHint")} control={<Select value={preferences.theme} onChange={(theme) => void update({ theme })} options={[{ value: "light", label: t("system.themeLight") }, { value: "forest", label: t("system.themeForest") }, { value: "dark", label: t("system.themeDark") }]} style={{ width: 150 }} />} />
      <SettingRow title={t("system.language")} hint={t("system.languageHint")} control={<Select value={preferences.language} onChange={(nextLanguage) => void update({ language: nextLanguage })} options={[{ value: "zh-CN", label: "简体中文" }, { value: "en", label: "English" }]} style={{ width: 150 }} />} />
      <SettingRow title={t("system.restore")} hint={t("system.restoreHint")} control={<Switch checked={preferences.restoreLastPage} onChange={(restoreLastPage) => void update({ restoreLastPage })} />} />
    </section>}

    {tab === "users" && isAdmin && <UsersPanel />}
    {tab === "workers" && isAdmin && <WorkerFleetPanel />}
    {tab === "runners" && isAdmin && <RunnerPoolPanel />}
    {tab === "assistantProviders" && isAdmin && <AssistantProvidersPanel />}
    {tab === "failureCategories" && isAdmin && <FailureCategoriesPanel />}
    {tab === "specSources" && isAdmin && <SpecSourcesPanel />}
    {tab === "auditLogs" && isAdmin && <AuditLogsPanel />}
    {tab === "executionArchive" && isAdmin && <ExecutionArchivePanel />}
    </div>
  </>;
}

/**
 * 执行器 (P1-3). Read-only: the fleet is steered by starting and stopping
 * processes, not from here.
 */
function WorkerFleetPanel() {
  const { t } = useTranslation();
  const [fleet, setFleet] = useState<WorkerFleet>();
  const [failed, setFailed] = useState(false);
  const [mode, setMode] = useState<WorkerMode>("endpoint");

  useEffect(() => {
    let active = true;
    const load = () => api.workers().then((next) => { if (active) { setFleet(next); setFailed(false); } }).catch(() => { if (active) setFailed(true); });
    void load();
    /* Heartbeats land every 10s, so polling faster would only redraw the same
       numbers. There is no event stream for this: it is a page you visit, not
       one you sit on. */
    const timer = setInterval(() => void load(), 10_000);
    return () => { active = false; clearInterval(timer); };
  }, []);

  if (failed) return <Empty title={t("workers.loadFailedTitle")} hint={t("workers.loadFailedHint")} />;
  if (!fleet) return null;

  /**
   * Modes are derived from what actually reported in, never hardcoded.
   *
   * Repository workers do not exist yet, so the switcher stays hidden — a
   * single-option control is noise. The day one registers, it appears on its
   * own, with no change here to "unhide" it.
   */
  const modes = [...new Set(fleet.workers.map((each) => each.mode))].sort();
  const active = modes.includes(mode) ? mode : modes[0] ?? "endpoint";
  const shown = fleet.workers.filter((each) => each.mode === active);
  const queue = fleet.queues[active];

  return <>
    {modes.length > 1 && <div className="segmented" role="tablist">
      {modes.map((each) => (
        <button key={each} role="tab" aria-selected={each === active} className={`segmented-item${each === active ? " is-active" : ""}`} onClick={() => setMode(each)}>
          {t(`workers.mode.${each}`)}
        </button>
      ))}
    </div>}

    <div className="readouts">
      <Readout label={t("workers.online")} value={`${shown.filter((each) => each.online).length}/${shown.length}`} tip={t("workers.hint")} />
      <Readout label={t("workers.capacity")} value={fleet.capacity[active] ?? 0} />
      <Readout label={t("workers.inflight")} value={fleet.inflight[active] ?? 0} />
      {queue && <Readout label={t("workers.waiting")} value={queue.waiting} />}
      {queue && <Readout label={t("workers.failedJobs")} value={queue.failed} tone={queue.failed ? "fail" : undefined} />}
    </div>

    <h3 className="subhead" style={{ marginTop: "var(--s5)" }}>{t("workers.partitionTitle")} <HelpTip text={t("workers.partitionHint")} /></h3>
    <table className="grid" style={{ marginBottom: "var(--s5)" }}>
      <thead><tr>
        <th>{t("workers.partitionLabel")}</th>
        <th className="col-num">{t("workers.partitionOnline")}</th>
        <th className="col-num">{t("workers.capacity")}</th>
        <th className="col-num">{t("workers.inflight")}</th>
        <th className="col-num">{t("workers.waiting")}</th>
        <th className="col-num">{t("workers.failedJobs")}</th>
      </tr></thead>
      <tbody>{fleet.partitions.map((partition) => <tr key={partition.label}>
        <td className="mono">
          {partition.label}
          {/* online=0 的那一行是这张表存在的理由：指向它的执行会被直接拒绝（错误码
              2004），而不是排队等一个永远不来的执行器。 */}
          {!partition.online && <span className="muted"> · {t("workers.partitionNone")}</span>}
        </td>
        <td className="col-num mono">{partition.online}/{partition.total}</td>
        <td className="col-num mono">{partition.capacity}</td>
        <td className="col-num mono">{partition.inflight}</td>
        <td className="col-num mono">{partition.waiting}</td>
        <td className="col-num mono">{partition.failed}</td>
      </tr>)}</tbody>
    </table>

    {shown.length
      ? <table className="grid">
          <thead><tr>
            <th>{t("workers.worker")}</th>
            <th>{t("workers.partitionColumn")}</th>
            <th className="col-num">{t("workers.load")}</th>
            <th className="col-num">{t("workers.uptime")}</th>
            <th>{t("workers.lastSeen")}</th>
          </tr></thead>
          <tbody>{shown.map((worker) => <tr key={worker.id}>
            <td>
              <Status status={worker.online ? "running" : "canceled"} label={worker.online ? t("workers.statusOnline") : t("workers.statusOffline")} />
              <div className="mono muted">{worker.hostname} · pid {worker.pid}{worker.version ? ` · ${worker.version}` : ""}</div>
            </td>
            {/* 一台 worker 可以服务多个分区（单机开发的便利），所以这里是一组标签而不是
                一个值——它的容量已经在服务端按标签数拆分过。 */}
            <td className="mono">{worker.labels.join(", ")}</td>
            {/* 在途/容量 together, because either number alone says nothing
                about whether this worker is the busy one. */}
            <td className="col-num mono">{worker.inflight}/{worker.concurrency}</td>
            <td className="col-num mono">{formatDuration(Date.now() - new Date(worker.startedAt).getTime())}</td>
            <td className="mono muted">{new Date(worker.lastSeenAt).toLocaleTimeString()}</td>
          </tr>)}</tbody>
        </table>
      : <Empty title={t("workers.emptyTitle")} hint={t("workers.emptyHint")} />}
  </>;
}

/** Coarse by design: an exact uptime to the second is noise on this page. */
function formatDuration(ms: number) {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours}h ${minutes % 60}m` : `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

function SettingRow({ title, hint, control }: { title: string; hint: string; control: React.ReactNode }) { return <div className="setting-row"><div><strong>{title}</strong><p>{hint}</p></div>{control}</div>; }
