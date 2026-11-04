function LandingPage() {
  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 flex flex-col">

      {/* ── Navbar ── */}
      <header className="bg-white border-b border-gray-200 shadow-sm sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {/* Logo mark */}
            <div className="w-8 h-8 bg-green-600 rounded-lg flex items-center justify-center shadow-sm">
              <span className="text-white font-bold text-sm">$</span>
            </div>
            <span className="text-xl font-bold text-gray-900 tracking-tight">SpendTrack</span>
          </div>
          <nav className="hidden sm:flex items-center gap-6 text-sm text-gray-600">
            <a href="#features" className="hover:text-green-600 transition-colors">Features</a>
            <a href="#how-it-works" className="hover:text-green-600 transition-colors">How it works</a>
          </nav>
        </div>
      </header>

      {/* ── Hero Section ── */}
      <main className="flex-1">
        <section className="max-w-6xl mx-auto px-6 py-20 md:py-28 flex flex-col md:flex-row items-center gap-16">

          {/* Left — copy */}
          <div className="flex-1 text-center md:text-left">
            <span className="inline-block bg-green-50 text-green-700 text-xs font-semibold tracking-wide uppercase px-3 py-1 rounded-full mb-6 border border-green-200">
              Personal Finance Platform
            </span>
            <h1 className="text-4xl md:text-5xl font-extrabold text-gray-900 leading-tight mb-6">
              Take Control of <br />
              <span className="text-green-600">Your Money.</span>
            </h1>
            <p className="text-lg text-gray-500 leading-relaxed mb-10 max-w-lg">
              Track your income, manage expenses and understand your spending habits — all in one place.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center md:justify-start">
              <button className="bg-green-600 hover:bg-green-700 text-white font-semibold px-7 py-3 rounded-xl shadow-sm transition-colors text-sm">
                Get Started — It&apos;s Free
              </button>
              <button className="border border-gray-300 hover:border-gray-400 text-gray-700 font-semibold px-7 py-3 rounded-xl transition-colors text-sm bg-white">
                Learn More
              </button>
            </div>
          </div>

          {/* Right — finance visual */}
          <div className="flex-1 w-full max-w-sm md:max-w-none">
            <FinanceCard />
          </div>
        </section>

        {/* ── Features Section ── */}
        <section id="features" className="bg-white border-t border-gray-100 py-20">
          <div className="max-w-6xl mx-auto px-6">
            <h2 className="text-2xl md:text-3xl font-bold text-gray-900 text-center mb-3">
              Everything you need
            </h2>
            <p className="text-gray-500 text-center mb-12">
              Built for people who want clarity over their finances.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {features.map((feature) => (
                <FeatureCard key={feature.title} {...feature} />
              ))}
            </div>
          </div>
        </section>

        {/* ── How it works ── */}
        <section id="how-it-works" className="py-20">
          <div className="max-w-6xl mx-auto px-6">
            <h2 className="text-2xl md:text-3xl font-bold text-gray-900 text-center mb-3">
              How it works
            </h2>
            <p className="text-gray-500 text-center mb-12">Three simple steps to financial clarity.</p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {steps.map((step, i) => (
                <StepCard key={step.title} number={i + 1} {...step} />
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* ── Footer ── */}
      <footer className="bg-white border-t border-gray-200 py-6">
        <div className="max-w-6xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-5 h-5 bg-green-600 rounded flex items-center justify-center">
              <span className="text-white font-bold text-xs">$</span>
            </div>
            <span className="text-sm font-semibold text-gray-700">SpendTrack</span>
          </div>
          <p className="text-xs text-gray-400">© 2026 SpendTrack. Personal Finance Platform.</p>
        </div>
      </footer>
    </div>
  )
}

/* ── Finance illustration card ── */
function FinanceCard() {
  const months = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov']
  const bars   = [55, 72, 48, 85, 63]

  return (
    <div className="bg-white rounded-2xl shadow-md border border-gray-100 p-6 w-full">
      {/* Card header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <p className="text-xs text-gray-400 uppercase tracking-wide mb-1">Monthly Overview</p>
          <p className="text-2xl font-bold text-gray-900">₹42,850</p>
        </div>
        <div className="bg-green-50 text-green-700 text-xs font-semibold px-3 py-1 rounded-full border border-green-200">
          ↑ 12% this month
        </div>
      </div>

      {/* Mini bar chart */}
      <div className="flex items-end gap-3 h-24 mb-6">
        {bars.map((h, i) => (
          <div key={i} className="flex-1 flex flex-col items-center gap-1">
            <div
              className={`w-full rounded-t-md transition-all ${i === 3 ? 'bg-green-600' : 'bg-green-100'}`}
              style={{ height: `${h}%` }}
            />
            <span className="text-xs text-gray-400">{months[i]}</span>
          </div>
        ))}
      </div>

      {/* Summary rows */}
      <div className="space-y-3">
        {summaryItems.map((item) => (
          <div key={item.label} className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className={`w-2.5 h-2.5 rounded-full ${item.dot}`} />
              <span className="text-sm text-gray-600">{item.label}</span>
            </div>
            <span className={`text-sm font-semibold ${item.color}`}>{item.value}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

const summaryItems = [
  { label: 'Income',   value: '₹65,000', color: 'text-green-600', dot: 'bg-green-500' },
  { label: 'Expenses', value: '₹22,150', color: 'text-red-500',   dot: 'bg-red-400'   },
  { label: 'Savings',  value: '₹42,850', color: 'text-blue-600',  dot: 'bg-blue-400'  },
]

/* ── Feature card ── */
function FeatureCard({ icon, title, description }) {
  return (
    <div className="bg-gray-50 border border-gray-100 rounded-2xl p-6 hover:shadow-sm transition-shadow">
      <div className="text-2xl mb-4">{icon}</div>
      <h3 className="text-base font-semibold text-gray-900 mb-2">{title}</h3>
      <p className="text-sm text-gray-500 leading-relaxed">{description}</p>
    </div>
  )
}

const features = [
  {
    icon: '📊',
    title: 'Expense Analytics',
    description: 'Visualize where your money goes each month with intuitive charts and spending summaries.',
  },
  {
    icon: '🏷️',
    title: 'Smart Categorization',
    description: 'Automatically group transactions into categories like Food, Travel, Rent and more.',
  },
  {
    icon: '💰',
    title: 'Budget Planning',
    description: 'Set monthly budgets per category and get alerts before you overspend.',
  },
  {
    icon: '📈',
    title: 'Income Tracking',
    description: 'Log multiple income sources and see your net financial position at a glance.',
  },
  {
    icon: '📅',
    title: 'Monthly Reports',
    description: 'Get clear monthly summaries that help you spot trends and make better decisions.',
  },
  {
    icon: '🔒',
    title: 'Private & Secure',
    description: 'Your financial data stays yours. No third-party sharing, ever.',
  },
]

/* ── Step card ── */
function StepCard({ number, title, description }) {
  return (
    <div className="text-center px-4">
      <div className="w-12 h-12 bg-green-600 text-white rounded-full flex items-center justify-center text-lg font-bold mx-auto mb-4 shadow-sm">
        {number}
      </div>
      <h3 className="text-base font-semibold text-gray-900 mb-2">{title}</h3>
      <p className="text-sm text-gray-500 leading-relaxed">{description}</p>
    </div>
  )
}

const steps = [
  {
    title: 'Add your transactions',
    description: 'Log income and expenses manually or import them from your bank.',
  },
  {
    title: 'Set your budgets',
    description: 'Define monthly spending limits per category and track progress in real time.',
  },
  {
    title: 'Analyse and improve',
    description: 'Review reports, spot patterns and adjust your habits to reach financial goals.',
  },
]

export default LandingPage

