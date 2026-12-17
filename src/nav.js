// badge: key into the live counts from overview.php (see useBadges in Layout.jsx)
export const NAV = [
  {
    section: 'Run',
    items: [
      { key: 'overview', label: 'Overview', icon: 'grid', to: '/' },
      { key: 'pgs', label: 'PGs', icon: 'home', to: '/pgs' },
      { key: 'owners', label: 'Owners', icon: 'briefcase', to: '/owners' },
      { key: 'tenants', label: 'Tenants', icon: 'users', to: '/tenants' },
      { key: 'leads', label: 'Leads & bookings', icon: 'inbox', to: '/leads', badge: 'leads' },
      { key: 'reviews', label: 'Reviews', icon: 'star', to: '/reviews' },
    ],
  },
  {
    section: 'Grow',
    items: [
      { key: 'owner-health', label: 'Owner health', icon: 'pulse', to: '/owner-health' },
      { key: 'sales', label: 'Sales pipeline', icon: 'target', to: '/sales' },
      { key: 'demand', label: 'Demand by area', icon: 'pin', to: '/demand' },
    ],
  },
  {
    section: 'Money',
    items: [
      { key: 'subscriptions', label: 'Subscriptions', icon: 'card', to: '/subscriptions', badge: 'subscriptions' },
      { key: 'rent', label: 'Rent & payments', icon: 'rupee', to: '/rent' },
    ],
  },
  {
    section: 'Trust & support',
    items: [
      { key: 'verification', label: 'Verification', icon: 'shield', to: '/verification', badge: 'verification' },
      { key: 'fraud', label: 'Fraud checks', icon: 'alert', to: '/fraud' },
      { key: 'support', label: 'Support', icon: 'chat', to: '/support', badge: 'support' },
      { key: 'partners', label: 'Service partners', icon: 'truck', to: '/partners' },
      { key: 'broadcasts', label: 'Broadcasts', icon: 'send', to: '/broadcasts' },
    ],
  },
  {
    section: 'Admin',
    items: [
      { key: 'audit', label: 'Audit log', icon: 'list', to: '/audit' },
      { key: 'settings', label: 'Settings', icon: 'sliders', to: '/settings' },
    ],
  },
]

export const ALL_ITEMS = NAV.flatMap((s) => s.items)
