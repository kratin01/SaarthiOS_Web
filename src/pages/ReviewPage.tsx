/**
 * Month in review: one month told through the user's own records, with a short
 * write-up from the insight agent on top. The numbers arrive first; the story
 * is an AI call, so it fills in when it is ready and never holds the page up.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { reviewApi } from '@/api';
import { errorMessage } from '@/api/http';
import { useFetch } from '@/hooks/useFetch';
import { Page, PageHeader } from '@/components/layout/Page';
import { Card } from '@/components/ui/Card';
import { MonthPicker } from '@/components/ui/MonthPicker';
import { EmptyState, ErrorState, Loading } from '@/components/ui/States';
import { BarsChart, TrendChart } from '@/components/charts/Charts';
import {
  CalendarIcon,
  ChatIcon,
  CheckIcon,
  CopyIcon,
  DumbbellIcon,
  HeartIcon,
  LeafIcon,
  RepeatIcon,
  SparkIcon,
  TargetIcon,
  TrendIcon,
  WalletIcon,
  agentIcon
} from '@/components/ui/Icons';
import {
  CHART_COLORS,
  formatDay,
  formatMoney,
  isMonthRange,
  labelise,
  monthRangeLabel,
  plainPunctuation
} from '@/lib/format';
import { defaultReviewMonth } from '@/lib/review';
import type { MonthReview, ReviewStory } from '@/types';

const ACCENT = {
  expense: '#C08457',
  health: '#6F9E7E',
  invest: '#6B87A8',
  subscription: '#A8829E',
  brand: '#4E7C6B',
  custom: '#8E7CC3'
};

type RhythmView = 'daily' | 'weekly' | 'calendar';
type SpendListView = 'purchases' | 'places';

interface StoryState {
  month: string;
  data: ReviewStory | null;
  loading: boolean;
  error: string | null;
}

export function ReviewPage() {
  const [params, setParams] = useSearchParams();
  const asked = params.get('month') ?? '';
  const month = isMonthRange(asked) ? asked : defaultReviewMonth();

  const review = useFetch(() => reviewApi.month(month), [month]);
  const [storyState, setStoryState] = useState<StoryState>({
    month,
    data: null,
    loading: false,
    error: null
  });
  const [rewriting, setRewriting] = useState(false);
  const [rewriteError, setRewriteError] = useState<string | null>(null);
  const [copied, setCopied] = useState<'yes' | 'failed' | null>(null);
  const [rhythmView, setRhythmView] = useState<RhythmView>('daily');
  const [spendListView, setSpendListView] = useState<SpendListView>('purchases');
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  const storyRequest = useRef(0);
  const activeMonth = useRef(month);
  activeMonth.current = month;

  const data = review.data?.month === month ? review.data : null;
  const story = storyState.month === month ? storyState.data : null;
  const storyLoading = storyState.month === month ? storyState.loading : Boolean(data && !isEmpty(data));
  const storyError = storyState.month === month ? storyState.error : null;

  const loadStory = useCallback(async (targetMonth: string) => {
    const request = ++storyRequest.current;
    setStoryState({ month: targetMonth, data: null, loading: true, error: null });
    try {
      const next = await reviewApi.story(targetMonth);
      if (request === storyRequest.current) {
        setStoryState({ month: targetMonth, data: next, loading: false, error: null });
      }
    } catch (err) {
      if (request === storyRequest.current) {
        setStoryState({
          month: targetMonth,
          data: null,
          loading: false,
          error: errorMessage(err, 'Could not load this data.')
        });
      }
    }
  }, []);

  // Reset per-month UI state immediately so old stories and errors never bleed across months.
  useEffect(() => {
    storyRequest.current += 1;
    setRewriteError(null);
    setRewriting(false);
    setSelectedDay(null);
    setStoryState({ month, data: null, loading: false, error: null });
  }, [month]);

  // Only ask the insight agent to write up months that actually have records.
  useEffect(() => {
    if (!data) return;
    if (isEmpty(data)) {
      storyRequest.current += 1;
      setStoryState({ month, data: null, loading: false, error: null });
      return;
    }
    void loadStory(month);
  }, [data, month, loadStory]);

  const money = (value: number) => formatMoney(value, data?.currency ?? 'INR');

  const rewrite = async () => {
    const targetMonth = month;
    setRewriting(true);
    setRewriteError(null);
    try {
      const next = await reviewApi.refreshStory(targetMonth);
      if (activeMonth.current === targetMonth) {
        setStoryState({ month: targetMonth, data: next, loading: false, error: null });
      }
    } catch (err) {
      if (activeMonth.current === targetMonth) {
        setRewriteError(errorMessage(err, 'Could not write it again right now.'));
      }
    } finally {
      if (activeMonth.current === targetMonth) setRewriting(false);
    }
  };

  const copy = async () => {
    if (!data) return;
    try {
      await navigator.clipboard.writeText(recapText(data, story, money));
      setCopied('yes');
    } catch {
      setCopied('failed');
    }
  };

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const header = (
    <PageHeader
      title="Month in review"
      subtitle="Your month, told by your own numbers."
      action={
        <div className="flex flex-wrap items-center gap-2">
          <MonthPicker value={month} onChange={(next) => setParams({ month: next })} />
          <button
            type="button"
            className="btn-ghost"
            onClick={() => void copy()}
            disabled={!data || isEmpty(data)}
          >
            {copied === 'yes' ? <CheckIcon className="h-4 w-4" /> : <CopyIcon className="h-4 w-4" />}
            {copied === 'yes' ? 'Copied' : copied === 'failed' ? 'Could not copy' : 'Copy recap'}
          </button>
        </div>
      }
    />
  );

  if (review.loading || (!data && !review.error)) {
    return (
      <Page>
        {header}
        <Loading label="Adding up your month" />
      </Page>
    );
  }
  if (review.error || !data) {
    return (
      <Page>
        {header}
        <ErrorState message={review.error ?? 'No data'} onRetry={review.reload} />
      </Page>
    );
  }
  if (isEmpty(data)) {
    return (
      <Page>
        {header}
        <Card className="animate-reveal-up">
          <EmptyState
            title={`Nothing logged in ${data.label} yet`}
            description="Tell the assistant what you spend and eat, and this page writes itself."
            action={
              <Link to="/chat" className="btn-primary">
                Open the assistant
              </Link>
            }
          />
        </Card>
      </Page>
    );
  }

  const { food, investing } = data;
  const m = data.money;
  const shortMonth = monthRangeLabel(month).split(' ')[0];
  const byDay = m.byDay ?? [];
  const byWeek = m.byWeek ?? [];
  const hasSpendingTrend = byDay.some((d) => d.amount > 0) || byWeek.some((w) => w.amount > 0);
  const topExpenses = m.topExpenses ?? [];
  const topMerchants = m.topMerchants ?? [];
  const hasMoneyDeepDive = topExpenses.length > 0 || topMerchants.length > 0;
  const hasFoodDeepDive = food.meals > 0;
  const effectiveSpendTab: SpendListView =
    spendListView === 'places' && topMerchants.length === 0 && topExpenses.length > 0
      ? 'purchases'
      : spendListView === 'purchases' && topExpenses.length === 0 && topMerchants.length > 0
        ? 'places'
        : spendListView;
  const momentCards = moments(data, money);
  const heroPills = buildHeroPills(data, money);

  return (
    <Page>
      {header}

      <div key={month}>
        <section className="card relative mb-6 overflow-hidden px-6 py-7 animate-reveal-up sm:px-8 sm:py-9">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 animate-float-slow rounded-full bg-brand-200/45 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-28 -left-16 h-56 w-56 animate-float-slow rounded-full bg-expense/15 blur-3xl [animation-delay:3s]"
          />
          <div className="relative">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xs font-medium uppercase tracking-[0.18em] text-muted">
                  {data.label}
                  {data.isCurrent ? ', so far' : ''}
                </p>
                {data.isCurrent && data.daysInMonth && (
                  <span className="rounded-full border border-line bg-canvas px-2.5 py-0.5 text-[11px] font-medium text-muted">
                    Day {data.daysCovered} of {data.daysInMonth}
                  </span>
                )}
              </div>
              {story && (
                <button
                  type="button"
                  onClick={() => void rewrite()}
                  disabled={rewriting}
                  className="btn-quiet -mr-2 -mt-2 px-2.5 py-1.5 text-xs"
                  aria-label="Write it again"
                  title="Write it again"
                >
                  <RepeatIcon className={`h-4 w-4 ${rewriting ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">{rewriting ? 'Writing...' : 'Write it again'}</span>
                </button>
              )}
            </div>

            {storyLoading && !story ? (
              <div className="mt-4" role="status">
                <span className="sr-only">Your insight agent is writing up your month</span>
                <p className="mb-3 inline-flex items-center gap-2 text-xs font-medium text-brand-700">
                  <SparkIcon className="h-3.5 w-3.5 animate-breathe" />
                  Writing your {shortMonth} story...
                </p>
                <div className="h-9 w-72 max-w-full animate-pulse rounded-lg bg-line" />
                <div className="mt-4 h-4 w-full max-w-xl animate-pulse rounded bg-line" />
                <div className="mt-2 h-4 w-2/3 max-w-md animate-pulse rounded bg-line" />
              </div>
            ) : story ? (
              <div className={`animate-fade-up ${rewriting ? 'opacity-60 transition-opacity' : ''}`}>
                <h2 className="mt-3 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
                  {plainPunctuation(story.persona)}
                </h2>
                <p className="mt-3 max-w-2xl text-base leading-relaxed text-ink/80">
                  {plainPunctuation(story.headline)}
                </p>
                {story.notice && (
                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted">
                    <p className="flex max-w-2xl items-start gap-2">
                      <SparkIcon className="mt-px h-3.5 w-3.5 shrink-0" />
                      {story.notice}
                    </p>
                    {story.source === 'rules' && (
                      <button
                        type="button"
                        onClick={() => void rewrite()}
                        disabled={rewriting}
                        className="chip hover:border-brand-200 hover:text-ink"
                      >
                        {rewriting ? 'Retrying...' : 'Try AI again'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="animate-fade-up">
                <h2 className="mt-3 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
                  Your {shortMonth} in numbers
                </h2>
                {storyError && (
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <p className="max-w-2xl text-sm text-muted">{storyError}</p>
                    <button
                      type="button"
                      onClick={() => void loadStory(month)}
                      className="chip hover:border-brand-200 hover:text-ink"
                    >
                      Try again
                    </button>
                  </div>
                )}
              </div>
            )}
            {rewriteError && <p className="mt-3 text-sm text-expense">{rewriteError}</p>}

            {heroPills.length > 0 && (
              <div className="mt-5 flex flex-wrap gap-2 border-t border-line/80 pt-4">
                {heroPills.map((pill, index) => (
                  <span
                    key={pill.label}
                    style={{ animationDelay: `${120 + index * 55}ms` }}
                    className="inline-flex animate-fade-up items-center gap-1.5 rounded-full border border-line bg-canvas/90 px-3 py-1 text-xs"
                  >
                    <span className="text-muted">{pill.label}</span>
                    <span className="font-medium text-ink">{pill.value}</span>
                  </span>
                ))}
              </div>
            )}
          </div>
        </section>

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <BigNumber
            label={data.isCurrent ? 'Spent so far' : 'Spent'}
            value={m.total}
            format={money}
            hint={changeHint(m)}
            hintTone={
              m.changePct === null ? 'muted' : m.changePct > 0 ? 'expense' : m.changePct < 0 ? 'health' : 'muted'
            }
            progress={m.budgetUsedPct !== null ? Math.min(100, m.budgetUsedPct) : null}
            progressColor={m.budgetUsedPct !== null && m.budgetUsedPct > 100 ? ACCENT.expense : ACCENT.brand}
            icon={<WalletIcon className="h-4 w-4" />}
            accent={ACCENT.expense}
            delay={40}
          />
          <BigNumber
            label="No-spend days"
            value={m.noSpendDays}
            hint={`out of ${plural(data.daysCovered, 'day')}`}
            progress={data.daysCovered ? Math.round((m.noSpendDays / data.daysCovered) * 100) : null}
            progressColor={ACCENT.health}
            icon={<CheckIcon className="h-4 w-4" />}
            accent={ACCENT.health}
            delay={100}
          />
          <BigNumber
            label="Meals logged"
            value={food.meals}
            hint={
              food.daysLogged
                ? `across ${plural(food.daysLogged, 'day')}${food.avgCalories ? `, ~${food.avgCalories} kcal/day` : ''}`
                : 'Tell the assistant what you eat'
            }
            icon={<LeafIcon className="h-4 w-4" />}
            accent={ACCENT.health}
            delay={160}
          />
          <BigNumber
            label="Invested"
            value={investing.total}
            format={money}
            hint={
              investing.count
                ? `${plural(investing.count, 'contribution')}${investing.savingsRate ? `, ${investing.savingsRate}% saved` : ''}`
                : 'Nothing invested this month'
            }
            icon={<TrendIcon className="h-4 w-4" />}
            accent={ACCENT.invest}
            delay={220}
          />
        </div>

        {hasSpendingTrend && (
          <Card
            title="Spending rhythm"
            description={rhythmSummary(byDay, byWeek, money)}
            action={
              <div className="flex flex-wrap gap-1">
                {(['daily', 'weekly', 'calendar'] as RhythmView[]).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setRhythmView(tab)}
                    aria-pressed={rhythmView === tab}
                    className={`chip ${rhythmView === tab ? 'chip-active' : ''}`}
                  >
                    {tab === 'daily' ? 'Daily' : tab === 'weekly' ? 'Weekly' : 'Calendar'}
                  </button>
                ))}
              </div>
            }
            className="mb-6 animate-reveal-up [animation-delay:140ms]"
          >
            {rhythmView === 'daily' && (
              <div className="animate-fade-up">
                <TrendChart
                  data={byDay}
                  xKey="date"
                  yKey="amount"
                  color={ACCENT.expense}
                  height={210}
                  formatX={(key) => formatDay(day(key))}
                  formatY={(val) => formatMoney(val, data.currency, true)}
                />
              </div>
            )}
            {rhythmView === 'weekly' && (
              <div className="animate-fade-up">
                <BarsChart
                  data={byWeek}
                  xKey="label"
                  yKey="amount"
                  color={ACCENT.expense}
                  height={210}
                  formatY={(val) => formatMoney(val, data.currency, true)}
                />
              </div>
            )}
            {rhythmView === 'calendar' && (
              <SpendingCalendar
                days={byDay}
                selected={selectedDay}
                onSelect={setSelectedDay}
                money={money}
              />
            )}
          </Card>
        )}

        <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-5">
          <Card
            title="Where it went"
            description={`${money(m.total)} across ${plural(m.transactions, 'transaction')}`}
            className="animate-reveal-up [animation-delay:180ms] lg:col-span-3"
          >
            {m.categories.length ? (
              <>
                <ul className="space-y-3.5">
                  {m.categories.map((row, index) => (
                    <li key={row.category}>
                      <div className="flex items-baseline justify-between gap-2 text-sm">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: CHART_COLORS[index % CHART_COLORS.length] }}
                          />
                          <span className="truncate font-medium text-ink">{labelise(row.category)}</span>
                          <CategoryDelta row={row} hasPrevious={m.previous.total > 0} />
                        </div>
                        <span className="shrink-0 text-muted">
                          {row.share}% <span className="ml-2 font-medium text-ink">{money(row.amount)}</span>
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-canvas">
                        <div
                          className="h-full origin-left animate-grow-x rounded-full"
                          style={{
                            width: `${Math.max(row.share, 2)}%`,
                            animationDelay: `${160 + index * 70}ms`,
                            backgroundColor: CHART_COLORS[index % CHART_COLORS.length]
                          }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>

                {m.weekendShare !== null && m.transactions >= 3 && (
                  <div className="mt-5 border-t border-line pt-4">
                    <div className="mb-1.5 flex items-center justify-between text-xs text-muted">
                      <span>
                        Weekdays {100 - m.weekendShare}%
                        {typeof m.weekdayAmount === 'number' ? ` (${money(m.weekdayAmount)})` : ''}
                      </span>
                      <span>
                        Weekends {m.weekendShare}%
                        {typeof m.weekendAmount === 'number' ? ` (${money(m.weekendAmount)})` : ''}
                      </span>
                    </div>
                    <div className="flex h-2 overflow-hidden rounded-full bg-canvas">
                      <div
                        className="h-full origin-left animate-grow-x bg-brand-400"
                        style={{ width: `${100 - m.weekendShare}%` }}
                      />
                      <div
                        className="h-full origin-left animate-grow-x bg-expense"
                        style={{ width: `${m.weekendShare}%`, animationDelay: '120ms' }}
                      />
                    </div>
                  </div>
                )}
              </>
            ) : (
              <EmptyState title="No spending this month" />
            )}
          </Card>

          <div className="space-y-4 lg:col-span-2">
            {story && story.highlights.length > 0 && (
              <Card title="What stood out" className="animate-reveal-up [animation-delay:220ms]">
                <ol className="space-y-3.5">
                  {story.highlights.map((item, index) => (
                    <li
                      key={index}
                      style={{ animationDelay: `${240 + index * 80}ms` }}
                      className="flex animate-fade-up gap-3"
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-semibold text-brand-700">
                        {index + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-ink">{plainPunctuation(item.title)}</p>
                        <p className="mt-0.5 text-sm leading-relaxed text-muted">
                          {plainPunctuation(item.text)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </Card>
            )}
            {story?.nudge && (
              <section className="card animate-reveal-up border-brand-200 bg-brand-50 px-5 py-4 [animation-delay:280ms]">
                <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-brand-700">
                  <TargetIcon className="h-4 w-4" />
                  For next month
                </p>
                <p className="mt-2 text-sm leading-relaxed text-ink">{plainPunctuation(story.nudge)}</p>
              </section>
            )}
            {!story && (
              <Card title="What stood out" className="animate-reveal-up [animation-delay:220ms]">
                <p className="flex items-start gap-2 text-sm text-muted">
                  <SparkIcon className={`mt-0.5 h-4 w-4 shrink-0 ${storyLoading ? 'animate-breathe' : ''}`} />
                  {storyLoading
                    ? 'Your insight agent is reading the month.'
                    : 'The written highlights appear here when an AI provider is set up.'}
                </p>
              </Card>
            )}
          </div>
        </div>

        {(hasMoneyDeepDive || hasFoodDeepDive) && (
          <div
            className={`mb-6 grid grid-cols-1 gap-4 ${
              hasMoneyDeepDive && hasFoodDeepDive ? 'lg:grid-cols-2' : ''
            }`}
          >
            {hasMoneyDeepDive && (
              <Card
                title={effectiveSpendTab === 'purchases' ? 'Biggest purchases' : 'Top places'}
                description={
                  effectiveSpendTab === 'purchases'
                    ? 'The single expenses that moved the needle most.'
                    : 'Where you spent the most this month.'
                }
                action={
                  topExpenses.length > 0 && topMerchants.length > 0 ? (
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => setSpendListView('purchases')}
                        aria-pressed={effectiveSpendTab === 'purchases'}
                        className={`chip ${effectiveSpendTab === 'purchases' ? 'chip-active' : ''}`}
                      >
                        Purchases
                      </button>
                      <button
                        type="button"
                        onClick={() => setSpendListView('places')}
                        aria-pressed={effectiveSpendTab === 'places'}
                        className={`chip ${effectiveSpendTab === 'places' ? 'chip-active' : ''}`}
                      >
                        Places
                      </button>
                    </div>
                  ) : undefined
                }
                className="animate-reveal-up [animation-delay:240ms]"
              >
                {effectiveSpendTab === 'purchases' ? (
                  <ul className="divide-y divide-line">
                    {topExpenses.map((row, index) => (
                      <li
                        key={`${row.date}-${row.label}-${index}`}
                        className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-canvas text-xs font-semibold text-muted">
                            {index + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-ink">{row.label}</p>
                            <p className="truncate text-xs text-muted">
                              {row.merchant && row.merchant !== row.label ? `${row.merchant} · ` : ''}
                              {labelise(row.category)} · {formatDay(day(row.date))}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 text-sm font-semibold tabular-nums text-ink">
                          {money(row.amount)}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <ul className="space-y-3">
                    {topMerchants.map((place, index) => (
                      <li key={place.merchant}>
                        <div className="flex items-baseline justify-between gap-2 text-sm">
                          <span className="truncate font-medium text-ink">{place.merchant}</span>
                          <span className="shrink-0 text-xs text-muted">
                            {plural(place.count, 'visit')}{' '}
                            <span className="ml-1.5 text-sm font-semibold text-ink">{money(place.amount)}</span>
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-canvas">
                          <div
                            className="h-full origin-left animate-grow-x rounded-full bg-expense/80"
                            style={{
                              width: `${Math.max(place.share, 3)}%`,
                              animationDelay: `${120 + index * 60}ms`
                            }}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            )}

            {hasFoodDeepDive && (
              <Card
                title="Food and nutrition"
                description={`Average per logged day across ${plural(food.daysLogged, 'day')} (estimated)`}
                className="animate-reveal-up [animation-delay:280ms]"
              >
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <GoalBar
                      label="Daily calories"
                      value={`${food.avgCalories.toLocaleString('en-IN')} kcal`}
                      goal={food.calorieGoal ? `goal ${food.calorieGoal.toLocaleString('en-IN')} kcal` : ''}
                      pct={food.calorieGoal ? Math.min(100, Math.round((food.avgCalories / food.calorieGoal) * 100)) : null}
                      accent={ACCENT.health}
                    />
                    <GoalBar
                      label="Daily protein"
                      value={`${food.avgProtein} g`}
                      goal={food.proteinGoal ? `goal ${food.proteinGoal} g` : ''}
                      pct={food.proteinGoal ? Math.min(100, Math.round((food.avgProtein / food.proteinGoal) * 100)) : null}
                      accent={ACCENT.brand}
                    />
                  </div>

                  {((food.avgCarbs ?? 0) > 0 || (food.avgFat ?? 0) > 0 || food.avgProtein > 0) && (
                    <MacroSplit
                      protein={food.avgProtein}
                      carbs={food.avgCarbs ?? 0}
                      fat={food.avgFat ?? 0}
                    />
                  )}

                  {(food.byMealType?.length ?? 0) > 0 && (
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {food.byMealType?.map((bucket) => (
                        <div
                          key={bucket.mealType}
                          className="rounded-xl border border-line bg-canvas/70 px-3 py-2"
                        >
                          <p className="text-[11px] font-medium uppercase tracking-wide text-muted">
                            {labelise(bucket.mealType)}
                          </p>
                          <p className="mt-0.5 text-sm font-semibold text-ink">
                            {bucket.avgCalories} kcal
                          </p>
                          <p className="text-[11px] text-muted">{plural(bucket.count, 'log')}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  {(food.topFoods?.length ?? 0) > 0 && (
                    <div>
                      <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">
                        Most logged foods
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {food.topFoods?.map((item) => (
                          <span
                            key={item.name}
                            className="inline-flex items-center gap-1.5 rounded-full border border-line bg-canvas px-2.5 py-1 text-xs text-ink"
                          >
                            <span>{item.name}</span>
                            <span className="text-muted">x{item.count}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </Card>
            )}
          </div>
        )}

        {momentCards.length > 0 && (
          <>
            <h2 className="mb-3 text-sm font-semibold text-ink">Moments</h2>
            <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {momentCards.map(({ key, icon: Icon, ...moment }, index) => (
                <Moment
                  key={key}
                  icon={<Icon className="h-5 w-5" />}
                  delay={120 + Math.min(index, 8) * 55}
                  {...moment}
                />
              ))}
            </div>
          </>
        )}

        {(investing.byType?.length ?? 0) > 0 && (
          <Card
            title="Money put away"
            description={`${money(investing.total)} across ${plural(investing.count, 'contribution')}${
              investing.savingsRate ? ` · ${investing.savingsRate}% of total outflow` : ''
            }`}
            className="mb-6 animate-reveal-up"
          >
            <ul className="space-y-3">
              {investing.byType?.map((row, index) => (
                <li key={row.type}>
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="font-medium text-ink">
                      {labelise(row.type)}{' '}
                      <span className="font-normal text-muted">({plural(row.count, 'entry', 'entries')})</span>
                    </span>
                    <span className="shrink-0 text-muted">
                      {row.share}% <span className="ml-2 font-medium text-ink">{money(row.amount)}</span>
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-canvas">
                    <div
                      className="h-full origin-left animate-grow-x rounded-full"
                      style={{
                        width: `${Math.max(row.share, 2)}%`,
                        animationDelay: `${100 + index * 60}ms`,
                        backgroundColor: ACCENT.invest
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        )}

        {data.agents.length > 0 && (
          <Card title="Your agents" className="mb-6 animate-reveal-up">
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {data.agents.map((agent, index) => {
                const Icon = agentIcon(agent.icon);
                return (
                  <li
                    key={agent.name}
                    style={{ animationDelay: `${80 + index * 55}ms` }}
                    className="flex animate-fade-up items-center gap-3 rounded-xl border border-line px-4 py-3 transition duration-200 hover:-translate-y-0.5 hover:border-brand-200"
                  >
                    <span
                      className="rounded-lg p-1.5"
                      style={{ backgroundColor: `${ACCENT.custom}1A`, color: ACCENT.custom }}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink">{agent.name}</p>
                      <p className="truncate text-xs text-muted">
                        {plural(agent.entries, 'entry', 'entries')}
                        {agent.stat && ` · ${statText(agent.stat)}`}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>
        )}

        <p className="text-center text-xs text-muted">
          Every number comes from what you logged. Nutrition figures are estimates.
        </p>
      </div>
    </Page>
  );
}

const isEmpty = (data: MonthReview) =>
  !data.money.transactions && !data.food.meals && !data.investing.count && !data.agents.length;

const plural = (count: number, one: string, many = `${one}s`) =>
  `${count.toLocaleString('en-IN')} ${count === 1 ? one : many}`;

/** Noon, so a `YYYY-MM-DD` key never slips to the day before in western timezones. */
const day = (key: string) => new Date(`${key}T12:00:00`);

function changeHint(m: MonthReview['money']) {
  if (m.changePct === null) return plural(m.transactions, 'transaction');
  const direction = m.changePct > 0 ? 'Up' : m.changePct < 0 ? 'Down' : 'Level';
  const when = m.previous.partial ? ' at this point' : '';
  return `${direction} ${Math.abs(m.changePct)}% on ${m.previous.label}${when}`;
}

function buildHeroPills(data: MonthReview, money: (value: number) => string) {
  const { money: m, investing } = data;
  const pills: { label: string; value: string }[] = [];
  if (m.transactions > 0) {
    pills.push({ label: 'Daily average', value: money(m.dailyAverage) });
    if (m.averageTransaction) {
      pills.push({ label: 'Avg expense', value: money(m.averageTransaction) });
    }
    if (data.isCurrent && m.projectedTotal) {
      pills.push({ label: 'Month-end pace', value: money(m.projectedTotal) });
    }
    if (m.budget && m.budgetUsedPct !== null) {
      pills.push({ label: 'Budget', value: `${m.budgetUsedPct}% of ${money(m.budget)}` });
    }
  }
  if (investing.savingsRate) {
    pills.push({ label: 'Invested share', value: `${investing.savingsRate}%` });
  }
  return pills;
}

function rhythmSummary(
  byDay: { date: string; amount: number; transactions: number }[],
  byWeek: { label: string; amount: number }[],
  money: (value: number) => string
) {
  const peakWeek = byWeek.reduce<{ label: string; amount: number } | null>(
    (best, row) => (row.amount > (best?.amount ?? 0) ? row : best),
    null
  );
  const spendDays = byDay.filter((d) => d.amount > 0).length;
  if (peakWeek && peakWeek.amount > 0) {
    return `${peakWeek.label} was heaviest at ${money(peakWeek.amount)} · spent on ${plural(spendDays, 'day')}`;
  }
  return `Spent on ${plural(spendDays, 'day')}`;
}

const statText = (stat: { label: string; unit: string; total: number }) =>
  `${stat.total.toLocaleString('en-IN')}${stat.unit ? ` ${stat.unit}` : ''} ${stat.label.toLowerCase()}`;

function CategoryDelta({
  row,
  hasPrevious
}: {
  row: MonthReview['money']['categories'][number];
  hasPrevious: boolean;
}) {
  if (typeof row.changePct === 'number') {
    const up = row.changePct > 0;
    const flat = row.changePct === 0;
    const tone = flat
      ? 'bg-canvas text-muted'
      : up
        ? 'bg-expense/10 text-expense'
        : 'bg-health/15 text-health';
    return (
      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${tone}`}>
        {flat ? 'Same' : `${up ? '+' : ''}${row.changePct}%`}
      </span>
    );
  }
  if (hasPrevious && row.previousAmount === 0) {
    return (
      <span className="shrink-0 rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-medium text-brand-700">
        New
      </span>
    );
  }
  return null;
}

function SpendingCalendar({
  days,
  selected,
  onSelect,
  money
}: {
  days: { date: string; amount: number; transactions: number }[];
  selected: string | null;
  onSelect: (date: string) => void;
  money: (value: number) => string;
}) {
  const max = Math.max(...days.map((d) => d.amount), 1);
  const active = days.find((d) => d.date === selected) ?? days.reduce(
    (best, row) => (row.amount > (best?.amount ?? -1) ? row : best),
    days[0]
  );

  const cellStyle = (amount: number) => {
    if (amount <= 0) return 'border-health/25 bg-health/10 text-ink hover:border-health/60';
    const ratio = amount / max;
    if (ratio >= 0.7) return 'border-expense/50 bg-expense/40 text-ink hover:border-expense';
    if (ratio >= 0.35) return 'border-expense/35 bg-expense/25 text-ink hover:border-expense/70';
    return 'border-expense/20 bg-expense/12 text-ink hover:border-expense/50';
  };

  return (
    <div className="animate-fade-up">
      <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
        {days.map((entry, index) => {
          const dayNum = Number(entry.date.slice(8, 10));
          const isSelected = active?.date === entry.date;
          return (
            <button
              key={entry.date}
              type="button"
              onClick={() => onSelect(entry.date)}
              onMouseEnter={() => onSelect(entry.date)}
              style={{ animationDelay: `${Math.min(index, 24) * 18}ms` }}
              aria-label={`${formatDay(day(entry.date))}: ${entry.amount > 0 ? money(entry.amount) : 'No spend'}`}
              className={`flex animate-fade-up flex-col items-center justify-center rounded-xl border px-1 py-2 text-center transition duration-150 ${cellStyle(entry.amount)} ${
                isSelected ? 'ring-2 ring-brand-400 ring-offset-1 ring-offset-surface' : ''
              }`}
            >
              <span className="text-xs font-semibold tabular-nums">{dayNum}</span>
              <span className="mt-0.5 text-[10px] text-muted">
                {entry.amount > 0 ? `${entry.transactions}` : '0'}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs">
        {active ? (
          <p className="text-ink">
            <span className="font-medium">{formatDay(day(active.date))}</span>:{' '}
            {active.amount > 0
              ? `${money(active.amount)} across ${plural(active.transactions, 'expense')}`
              : 'No spending recorded'}
          </p>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-3 text-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded border border-health/35 bg-health/15" />
            No spend
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded border border-expense/50 bg-expense/35" />
            Heavier day
          </span>
        </div>
      </div>
    </div>
  );
}

function GoalBar({
  label,
  value,
  goal,
  pct,
  accent
}: {
  label: string;
  value: string;
  goal: string;
  pct: number | null;
  accent: string;
}) {
  return (
    <div className="rounded-xl border border-line bg-canvas/70 px-3.5 py-3">
      <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 text-lg font-semibold tabular-nums text-ink">{value}</p>
      {goal && <p className="text-xs text-muted">{goal}</p>}
      {pct !== null && (
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface">
          <div
            className="h-full origin-left animate-grow-x rounded-full"
            style={{ width: `${Math.max(pct, 3)}%`, backgroundColor: accent }}
          />
        </div>
      )}
    </div>
  );
}

function MacroSplit({ protein, carbs, fat }: { protein: number; carbs: number; fat: number }) {
  const total = protein + carbs + fat;
  if (!total) return null;
  const pPct = Math.round((protein / total) * 100);
  const cPct = Math.round((carbs / total) * 100);
  const fPct = Math.max(0, 100 - pPct - cPct);

  return (
    <div>
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span>Average macro balance</span>
        <span>
          Protein {protein} g · Carbs {carbs} g · Fat {fat} g
        </span>
      </div>
      <div className="flex h-2 overflow-hidden rounded-full bg-canvas">
        <div
          className="h-full origin-left animate-grow-x"
          style={{ width: `${pPct}%`, backgroundColor: ACCENT.health }}
        />
        <div
          className="h-full origin-left animate-grow-x"
          style={{ width: `${cPct}%`, backgroundColor: ACCENT.invest, animationDelay: '90ms' }}
        />
        <div
          className="h-full origin-left animate-grow-x"
          style={{ width: `${fPct}%`, backgroundColor: ACCENT.expense, animationDelay: '180ms' }}
        />
      </div>
    </div>
  );
}

interface MomentData {
  key: string;
  icon: ComponentType<{ className?: string }>;
  accent: string;
  label: string;
  value: string;
  detail: string;
}

/** Only the moments worth celebrating that the month actually has; an empty one is never shown. */
function moments(data: MonthReview, money: (value: number) => string): MomentData[] {
  const { money: m, food, subscriptions, assistant } = data;
  const subNames = subscriptions.items?.slice(0, 3).map((item) => item.name).join(', ');
  const list: (MomentData | false)[] = [
    !!m.biggest && {
      key: 'biggest',
      icon: WalletIcon,
      accent: ACCENT.expense,
      label: 'Biggest purchase',
      value: money(m.biggest.amount),
      detail: [
        m.biggest.label,
        m.biggest.merchant && m.biggest.merchant !== m.biggest.label ? ` at ${m.biggest.merchant}` : '',
        `, ${formatDay(day(m.biggest.date))}`
      ].join('')
    },
    !!m.longestNoSpend && {
      key: 'streak',
      icon: CheckIcon,
      accent: ACCENT.health,
      label: 'Longest no-spend streak',
      value: plural(m.longestNoSpend.days, 'day'),
      detail: `${formatDay(day(m.longestNoSpend.from))} to ${formatDay(day(m.longestNoSpend.to))}`
    },
    !!m.busiestDay && {
      key: 'busiest',
      icon: CalendarIcon,
      accent: ACCENT.expense,
      label: 'Busiest day',
      value: money(m.busiestDay.amount),
      detail: day(m.busiestDay.date).toLocaleDateString('en-IN', {
        weekday: 'long',
        day: 'numeric',
        month: 'short'
      })
    },
    !!m.regular && {
      key: 'regular',
      icon: RepeatIcon,
      accent: ACCENT.subscription,
      label: 'Your regular',
      value: m.regular.merchant,
      detail: `${plural(m.regular.count, 'visit')}, ${money(m.regular.amount)}`
    },
    !!food.favourite && {
      key: 'food',
      icon: LeafIcon,
      accent: ACCENT.health,
      label: 'Favourite food',
      value: food.favourite.name,
      detail: `logged ${plural(food.favourite.count, 'time')}`
    },
    !!food.proteinGoal && food.proteinGoalDays > 0 && {
      key: 'protein',
      icon: DumbbellIcon,
      accent: ACCENT.health,
      label: 'Protein goal hit',
      value: plural(food.proteinGoalDays, 'day'),
      detail: `of ${plural(food.daysLogged, 'logged day')}, about ${food.avgProtein} g a day`
    },
    !!food.calorieGoal && food.onTargetDays > 0 && {
      key: 'calories',
      icon: HeartIcon,
      accent: ACCENT.health,
      label: 'Calories on target',
      value: plural(food.onTargetDays, 'day'),
      detail: `within 10% of ${food.calorieGoal} kcal, about ${food.avgCalories} kcal a day`
    },
    m.weekendShare !== null && m.transactions >= 3 && {
      key: 'weekend',
      icon: CalendarIcon,
      accent: ACCENT.invest,
      label: 'Weekend share',
      value: `${m.weekendShare}%`,
      detail: 'of your spending landed on Saturdays and Sundays'
    },
    !!(m.budget && m.budgetUsedPct !== null) && {
      key: 'budget',
      icon: TargetIcon,
      accent: ACCENT.expense,
      label: 'Budget used',
      value: `${m.budgetUsedPct}%`,
      detail: `of your ${money(m.budget ?? 0)} monthly budget`
    },
    subscriptions.active > 0 && {
      key: 'subscriptions',
      icon: RepeatIcon,
      accent: ACCENT.subscription,
      label: 'Subscriptions',
      value: `${money(subscriptions.monthly)} a month`,
      detail: subNames
        ? `${plural(subscriptions.active, 'service')} (${subNames})`
        : `${plural(subscriptions.active, 'service')} running`
    },
    assistant.messages > 0 && {
      key: 'assistant',
      icon: ChatIcon,
      accent: ACCENT.brand,
      label: 'Chats with Saarthi',
      value: plural(assistant.messages, 'message'),
      detail: m.viaChatShare !== null
        ? `${m.viaChatShare}% of expenses were logged by chat`
        : 'all in plain words'
    }
  ];
  return list.filter((item): item is MomentData => Boolean(item));
}

function BigNumber({
  label,
  value,
  format = (n) => n.toLocaleString('en-IN'),
  hint,
  hintTone = 'muted',
  progress = null,
  progressColor,
  icon,
  accent,
  delay = 0
}: {
  label: string;
  value: number;
  format?: (value: number) => string;
  hint: string;
  hintTone?: 'muted' | 'expense' | 'health';
  progress?: number | null;
  progressColor?: string;
  icon: ReactNode;
  accent: string;
  delay?: number;
}) {
  const shown = useCountUp(value);
  const hintClass =
    hintTone === 'expense'
      ? 'text-expense'
      : hintTone === 'health'
        ? 'text-health'
        : 'text-muted';

  return (
    <div
      style={{ animationDelay: `${delay}ms` }}
      className="card animate-reveal-up px-5 py-4 transition duration-200 hover:-translate-y-0.5 hover:border-brand-200/80 hover:shadow-lift"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
        <span className="rounded-lg p-1.5" style={{ backgroundColor: `${accent}1A`, color: accent }}>
          {icon}
        </span>
      </div>
      <p className="mt-3 text-2xl font-semibold tabular-nums text-ink sm:text-3xl">
        {format(Math.round(shown))}
      </p>
      <p className={`mt-1 text-xs ${hintClass}`}>{hint}</p>
      {progress !== null && (
        <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-canvas">
          <div
            className="h-full origin-left animate-grow-x rounded-full"
            style={{
              width: `${Math.max(Math.min(progress, 100), 2)}%`,
              animationDelay: `${delay + 120}ms`,
              backgroundColor: progressColor ?? accent
            }}
          />
        </div>
      )}
    </div>
  );
}

function Moment({
  icon,
  accent,
  label,
  value,
  detail,
  delay = 0
}: {
  icon: ReactNode;
  accent: string;
  label: string;
  value: string;
  detail: string;
  delay?: number;
}) {
  return (
    <div
      style={{ animationDelay: `${delay}ms` }}
      className="card flex animate-reveal-up gap-4 px-5 py-4 transition duration-200 hover:-translate-y-0.5 hover:border-brand-200/80 hover:shadow-lift"
    >
      <span
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
        style={{ backgroundColor: `${accent}1A`, color: accent }}
      >
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
        <p className="mt-1 truncate text-lg font-semibold text-ink">{value}</p>
        <p className="text-sm text-muted">{detail}</p>
      </div>
    </div>
  );
}

/** Counts up to `target` once, unless the person asked for less motion. */
function useCountUp(target: number, duration = 900) {
  const [value, setValue] = useState(() => (prefersStill() ? target : 0));
  const from = useRef(0);

  useEffect(() => {
    if (prefersStill()) {
      from.current = target;
      setValue(target);
      return;
    }
    const start = performance.now();
    const origin = from.current;
    let frame = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const next = origin + (target - origin) * (1 - (1 - progress) ** 3);
      from.current = next;
      setValue(next);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);

  return value;
}

const prefersStill = () =>
  typeof window.matchMedia !== 'function' ||
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Plain text for pasting into a chat or a note. */
function recapText(data: MonthReview, story: ReviewStory | null, money: (value: number) => string) {
  const m = data.money;
  return [
    `My ${data.label}${data.isCurrent ? ' so far' : ''} on SaarthiOS${story ? `: ${story.persona}` : ''}`,
    story?.headline ?? '',
    `Spent ${money(m.total)} across ${plural(m.transactions, 'transaction')}.`,
    m.longestNoSpend ? `Longest no-spend streak: ${plural(m.longestNoSpend.days, 'day')}.` : '',
    m.biggest ? `Biggest purchase: ${m.biggest.label}, ${money(m.biggest.amount)}.` : '',
    data.food.meals
      ? `Logged ${plural(data.food.meals, 'meal')} on ${plural(data.food.daysLogged, 'day')}.`
      : '',
    data.investing.total ? `Invested ${money(data.investing.total)}.` : '',
    story?.nudge ? `Next month: ${story.nudge}` : ''
  ]
    .filter(Boolean)
    .map(plainPunctuation)
    .join('\n');
}
