import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { reviewApi } from '@/api';
import type { MonthReview } from '@/types';
import { ReviewPage } from './ReviewPage';

vi.mock('@/api', () => ({ reviewApi: { month: vi.fn(), story: vi.fn(), refreshStory: vi.fn() } }));
vi.mock('@/components/charts/Charts', () => ({
  TrendChart: () => <div data-testid="trend-chart" />,
  BarsChart: () => <div data-testid="bars-chart" />
}));

const review: MonthReview = {
  month: '2026-10',
  label: 'October 2026',
  isCurrent: false,
  currency: 'INR',
  daysCovered: 31,
  daysInMonth: 31,
  money: {
    total: 12450,
    transactions: 18,
    dailyAverage: 402,
    averageTransaction: 692,
    budget: 20000,
    budgetUsedPct: 62,
    noSpendDays: 9,
    longestNoSpend: { from: '2026-10-08', to: '2026-10-11', days: 4 },
    busiestDay: { date: '2026-10-12', amount: 4200 },
    biggest: {
      amount: 3200,
      label: 'Laptop stand',
      merchant: 'Desk Co',
      category: 'shopping',
      date: '2026-10-12'
    },
    topExpenses: [
      { amount: 3200, label: 'Laptop stand', merchant: 'Desk Co', category: 'shopping', date: '2026-10-12' },
      { amount: 1800, label: 'Weekly groceries', merchant: 'Blinkit', category: 'groceries', date: '2026-10-05' }
    ],
    categories: [
      { category: 'groceries', amount: 6000, share: 48, previousAmount: 5000, changePct: 20 },
      { category: 'shopping', amount: 3200, share: 26, previousAmount: 4000, changePct: -20 }
    ],
    regular: { merchant: 'Chai Point', count: 5, amount: 600 },
    topMerchants: [
      { merchant: 'Desk Co', count: 1, amount: 3200, share: 26 },
      { merchant: 'Chai Point', count: 5, amount: 600, share: 5 }
    ],
    byDay: [
      { date: '2026-10-01', amount: 0, transactions: 0 },
      { date: '2026-10-12', amount: 4200, transactions: 2 }
    ],
    byWeek: [
      { week: 1, label: 'Week 1', from: '2026-10-01', to: '2026-10-07', amount: 1800, transactions: 4 },
      { week: 2, label: 'Week 2', from: '2026-10-08', to: '2026-10-14', amount: 4200, transactions: 2 }
    ],
    weekendAmount: 4358,
    weekdayAmount: 8092,
    weekendShare: 35,
    viaChatShare: 80,
    previous: { total: 15000, label: 'September 2026', partial: false },
    changePct: -17
  },
  food: {
    meals: 30,
    daysLogged: 12,
    avgCalories: 1900,
    calorieGoal: 2000,
    onTargetDays: 5,
    avgProtein: 70,
    avgCarbs: 210,
    avgFat: 55,
    proteinGoal: 90,
    proteinGoalDays: 6,
    favourite: { name: 'Poha', count: 4 },
    topFoods: [
      { name: 'Poha', count: 4 },
      { name: 'Roti', count: 12 }
    ],
    byMealType: [
      { mealType: 'breakfast', count: 10, avgCalories: 420 },
      { mealType: 'lunch', count: 12, avgCalories: 720 }
    ]
  },
  investing: {
    total: 5000,
    count: 1,
    topType: 'sip',
    byType: [{ type: 'sip', amount: 5000, count: 1, share: 100 }],
    savingsRate: 29
  },
  subscriptions: {
    monthly: 650,
    active: 2,
    items: [{ name: 'Netflix', monthly: 649, cycle: 'monthly' }]
  },
  agents: [{ name: 'Water', icon: 'drop', entries: 20, stat: { label: 'Glasses', unit: '', total: 140 } }],
  assistant: { messages: 42 }
};

const story = {
  persona: 'The Quiet Saver',
  headline: 'You spent less than September and kept four days free of spending.',
  highlights: [{ title: 'Groceries led the way', text: 'Nearly half of the month went on groceries.' }],
  nudge: 'Try one more no-spend weekend in November.',
  generatedAt: '2026-11-01T09:00:00.000Z'
};

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/review?month=2026-10']}>
      <ReviewPage />
    </MemoryRouter>
  );

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(reviewApi.month).mockResolvedValue(review);
  vi.mocked(reviewApi.story).mockResolvedValue(story);
});
afterEach(cleanup);

it('tells the month through its numbers, moments and story', async () => {
  renderPage();
  await screen.findByText('The Quiet Saver');
  expect(reviewApi.month).toHaveBeenCalledWith('2026-10');
  expect(screen.getByText(story.headline)).toBeTruthy();
  expect(screen.getByText('Down 17% on September 2026')).toBeTruthy();
  expect(screen.getByText(/Laptop stand at Desk Co/)).toBeTruthy();
  expect(screen.getByText('4 days')).toBeTruthy();
  expect(screen.getByText('Chai Point')).toBeTruthy();
  expect(screen.getAllByText('Poha').length).toBeGreaterThan(0);
  expect(screen.getByText('Roti')).toBeTruthy();
  expect(screen.getByText('Groceries')).toBeTruthy();
  expect(screen.getByText('Groceries led the way')).toBeTruthy();
  expect(screen.getByText(story.nudge)).toBeTruthy();
  expect(screen.getByText(/140 glasses/)).toBeTruthy();
});

it('copies a plain recap of the month', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  renderPage();
  await screen.findByText('The Quiet Saver');
  fireEvent.click(screen.getByRole('button', { name: /Copy recap/ }));
  await screen.findByText('Copied');
  const text = writeText.mock.calls[0][0] as string;
  expect(text).toContain('My October 2026 on SaarthiOS: The Quiet Saver');
  expect(text).toContain('Longest no-spend streak: 4 days.');
  expect(text).toContain('Next month: Try one more no-spend weekend');
});

it('still shows the numbers when the story cannot be written', async () => {
  vi.mocked(reviewApi.story).mockRejectedValue(new Error('no provider'));
  renderPage();
  await screen.findByText('Your October in numbers');
  expect(screen.getByText('Could not load this data.')).toBeTruthy();
  expect(screen.getByText('Chai Point')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Write it again' })).toBeNull();
});

it('rewrites the story on request', async () => {
  vi.mocked(reviewApi.refreshStory).mockResolvedValue({ ...story, persona: 'The Steady Planner' });
  renderPage();
  fireEvent.click(await screen.findByRole('button', { name: 'Write it again' }));
  await screen.findByText('The Steady Planner');
  expect(reviewApi.refreshStory).toHaveBeenCalledWith('2026-10');
});

it('explains a story written from the numbers when the AI could not answer and lets the user retry AI', async () => {
  vi.mocked(reviewApi.story).mockResolvedValue({
    ...story,
    source: 'rules',
    persona: 'The Weekend Explorer',
    notice: 'The insight agent could not write this up just now, so it comes straight from your numbers.'
  });
  vi.mocked(reviewApi.refreshStory).mockResolvedValue({ ...story, source: 'ai', notice: '' });
  renderPage();
  await screen.findByText('The Weekend Explorer');
  expect(screen.getByText(/comes straight from your numbers/)).toBeTruthy();
  expect(screen.queryByText(/usable JSON/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Try AI again' }));
  await screen.findByText('The Quiet Saver');
});

it('switches spending rhythm and deep-dive tabs cleanly', async () => {
  renderPage();
  await screen.findByText('The Quiet Saver');
  expect(screen.getByText('+20%')).toBeTruthy();
  expect(screen.getByText('-20%')).toBeTruthy();
  expect(screen.getByTestId('trend-chart')).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Weekly' }));
  expect(screen.getByTestId('bars-chart')).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Calendar' }));
  expect(screen.getByText(/across 2 expenses/)).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Places' }));
  expect(screen.getByText('Desk Co')).toBeTruthy();
  expect(screen.getByText('Average macro balance')).toBeTruthy();
});

it('invites the person to start logging when the month is empty without fetching a story', async () => {
  vi.mocked(reviewApi.month).mockResolvedValue({
    ...review,
    money: { ...review.money, transactions: 0 },
    food: { ...review.food, meals: 0 },
    investing: { total: 0, count: 0, topType: null },
    agents: []
  });
  renderPage();
  await screen.findByText('Nothing logged in October 2026 yet');
  expect(screen.getByRole('link', { name: 'Open the assistant' })).toBeTruthy();
  expect(reviewApi.story).not.toHaveBeenCalled();
  await waitFor(() =>
    expect((screen.getByRole('button', { name: /Copy recap/ }) as HTMLButtonElement).disabled).toBe(true)
  );
});

it('clears the previous month story immediately when switching months', async () => {
  let resolveSeptStory: (value: typeof story) => void = () => undefined;
  vi.mocked(reviewApi.month).mockImplementation(async (m) =>
    m === '2026-09'
      ? { ...review, month: '2026-09', label: 'September 2026' }
      : review
  );
  vi.mocked(reviewApi.story).mockImplementation((m) =>
    m === '2026-09'
      ? new Promise((resolve) => { resolveSeptStory = resolve; })
      : Promise.resolve(story)
  );

  renderPage();
  await screen.findByText('The Quiet Saver');

  fireEvent.click(screen.getByRole('button', { name: /October 2026/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Sep' }));

  await screen.findByText(/Writing your September story/);
  expect(screen.queryByText('The Quiet Saver')).toBeNull();

  resolveSeptStory({ ...story, persona: 'September Steady' });
  await screen.findByText('September Steady');
});
