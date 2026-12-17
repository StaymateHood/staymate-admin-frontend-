// Deterministic demo data so the panel looks the same on every load.
let seed = 42
const rand = () => {
  seed = (seed * 16807) % 2147483647
  return (seed - 1) / 2147483646
}
const pick = (arr) => arr[Math.floor(rand() * arr.length)]
const int = (min, max) => Math.floor(rand() * (max - min + 1)) + min
const phone = () => `+91 ${int(60000, 99999)} ${String(int(0, 99999)).padStart(5, '0')}`

export const inr = (n) => '₹' + Math.round(n).toLocaleString('en-IN')

export const CITIES = {
  Bengaluru: { code: 'BLR', areas: ['Whitefield', 'HSR Layout', 'Electronic City', 'BTM Layout', 'Marathahalli', 'Koramangala'] },
  Hyderabad: { code: 'HYD', areas: ['Kukatpally', 'Gachibowli', 'Hitech City', 'Madhapur'] },
  Tirupati: { code: 'TPT', areas: ['Tiruchanoor Road', 'Alipiri', 'Renigunta Road', 'Balaji Colony'] },
  Chennai: { code: 'CHN', areas: ['T Nagar', 'Velachery', 'OMR', 'Guindy'] },
  Pune: { code: 'PNQ', areas: ['Baner', 'Hinjewadi', 'Kharadi', 'Wakad'] },
}

const FIRST = ['Imran', 'Tarun', 'Praveen', 'Sneha', 'Kavya', 'Siddharth', 'Charan', 'Suresh', 'Varun', 'Yash', 'Arjun', 'Gayathri', 'Gopi', 'Kiran', 'Lokesh', 'Venkatesh', 'Rahul', 'Priya', 'Anil', 'Deepa']
const LAST = ['Desai', 'Varma', 'Shetty', 'Sharma', 'Kulkarni', 'Gupta', 'Joshi', 'Iyer', 'Raju', 'Chowdary', 'Khan', 'Reddy', 'Naidu', 'Rao', 'Menon']
const PG_NAMES = ['Aashray', 'Amrutha', 'Anand', 'Annapurna', 'Bloom', 'Brindavan', 'Cedar', 'Comfort Stay', 'Coral', 'Elite', 'Galaxy', 'Kalpataru', 'Metro', 'Orchid', 'Prestige', 'Saptagiri', 'Seshachala', 'Silver Oak', 'Srinivasa', 'Sri Venkateswara', 'Sunrise', 'Swagath', 'Tranquil', 'Tulasi', 'Vasavi', 'Green Leaf', 'Lotus', 'Nest', 'Royal', 'Shanti', 'Harmony', 'Lakeview']

const cityNames = Object.keys(CITIES)

export const owners = []
export const pgs = []

PG_NAMES.forEach((name, i) => {
  const city = cityNames[i % cityNames.length]
  const type = /Annapurna|Galaxy|Orchid|Sunrise|Sri Venkateswara|Nest/.test(name) ? 'Co-living' : pick(['Boys', 'Boys', 'Ladies'])
  const beds = int(30, 100)
  const filled = Math.min(beds, Math.round(beds * (0.35 + rand() * 0.62)))
  const rentPerBed = pick([6000, 7000, 7500, 8000, 9000, 9500])
  const expected = filled * rentPerBed
  const collected = expected * (0.2 + rand() * 0.15)
  const subRoll = rand()
  const subscription = subRoll < 0.6 ? 'Paying' : subRoll < 0.72 ? 'Payment failed' : subRoll < 0.84 ? 'Free trial' : 'Not subscribed'
  const listing = subscription === 'Not subscribed' && rand() < 0.7 ? 'Waiting for review' : 'Live'
  const ownerName = `${FIRST[i % FIRST.length]} ${LAST[(i * 7) % LAST.length]}`
  const ownerId = `OW-${1001 + i}`
  const id = `PG-${CITIES[city].code}-${String(int(1, 15)).padStart(3, '0')}`
  const pg = {
    id,
    name: `${name} ${type === 'Co-living' ? 'Co-living' : type + ' PG'}`,
    type,
    city,
    area: pick(CITIES[city].areas),
    owner: ownerName,
    ownerId,
    ownerPhone: phone(),
    beds,
    filled,
    expected,
    collected,
    subscription,
    subNote:
      subscription === 'Paying' ? `Next bill ${int(1, 28)} ${pick(['Dec', 'Jan'])}` :
      subscription === 'Payment failed' ? `Failed ${int(10, 28)} Nov` :
      subscription === 'Free trial' ? `Ends ${int(2, 14)} Dec` : '—',
    listing,
    verified: rand() < 0.65,
    featured: rand() < 0.12,
  }
  pgs.push(pg)
  owners.push({
    id: ownerId,
    name: ownerName,
    phone: pg.ownerPhone,
    email: `${ownerName.toLowerCase().replace(' ', '.')}${int(10, 99)}@gmail.com`,
    pgs: [pg.name],
    city,
    beds,
    subscription: subscription === 'Payment failed' ? 'Paying' : subscription === 'Not subscribed' && rand() < 0.3 ? 'Cancelled' : subscription,
    kyc: rand() < 0.85 ? 'KYC verified' : 'KYC to review',
    lastLogin: pick(['Today', '1 day ago', '4 days ago', '5 days ago', '7 days ago', '9 days ago', '11 days ago', '12 days ago', '18 days ago']),
    account: rand() < 0.94 ? 'Active' : 'Blocked',
  })
})
owners.sort((a, b) => a.name.localeCompare(b.name))

const TENANT_FIRST = ['Aditya', 'Rohan', 'Karthik', 'Nikhil', 'Sai', 'Vikram', 'Ananya', 'Meera', 'Pooja', 'Harsha', 'Manoj', 'Ravi']
const TENANT_LAST = ['Goud', 'Gupta', 'Iyer', 'Khan', 'Kulkarni', 'Mehta', 'Naidu', 'Nair', 'Patel', 'Pillai', 'Prasad', 'Reddy', 'Joshi']
export const tenants = Array.from({ length: 120 }, (_, i) => {
  const pg = pick(pgs)
  const rent = pick([4000, 6000, 7000, 7500, 8000, 9500, 10000])
  const deposit = rent * pick([1, 2])
  const rentStatus = rand() < 0.5 ? 'Paid' : rand() < 0.85 ? `Due ${int(2, 28)} Dec` : 'Overdue'
  const idCheck = rand() < 0.88 ? 'Verified' : rand() < 0.5 ? 'Not submitted' : 'Pending'
  const police = idCheck !== 'Verified' ? 'Not filed' : pick(['Done', 'Done', 'Done', 'Done', 'Not filed', 'Submitted to police'])
  return {
    id: `TN-${10000 + i}`,
    name: `${pick(TENANT_FIRST)} ${pick(TENANT_LAST)}`,
    phone: phone(),
    pg: pg.name,
    city: pg.city,
    room: `Room ${int(1, 6)}0${int(1, 4)} · B${int(1, 3)}`,
    rent,
    rentStatus,
    deposit: rand() < 0.8 ? deposit : deposit / 2,
    depositOf: deposit,
    idCheck,
    police,
    notice: rand() < 0.07,
    joined: `${int(1, 28)} ${pick(['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov'])} ${pick(['2025', '2026', '2026'])}`,
  }
}).sort((a, b) => a.name.localeCompare(b.name))

export const cityStats = cityNames
  .map((city) => {
    const list = pgs.filter((p) => p.city === city)
    return {
      city,
      pgs: list.length,
      beds: list.reduce((s, p) => s + p.beds, 0),
      filled: list.reduce((s, p) => s + p.filled, 0),
      collected: list.reduce((s, p) => s + p.collected, 0),
      expected: list.reduce((s, p) => s + p.expected, 0),
      paying: list.filter((p) => p.subscription === 'Paying').length,
      trial: list.filter((p) => p.subscription === 'Free trial').length,
    }
  })
  .sort((a, b) => b.pgs - a.pgs || b.beds - a.beds)

export const revenueByMonth = [
  ['Jan', 9.8], ['Feb', 10.6], ['Mar', 12.1], ['Apr', 11.2], ['May', 13.4], ['Jun', 16.8],
  ['Jul', 15.6], ['Aug', 16.9], ['Sept', 17.8], ['Oct', 19.6], ['Nov', 24.6], ['Dec', 22.6],
]
export const occupancyByMonth = [
  ['Jan', 58], ['Feb', 60], ['Mar', 61], ['Apr', 63], ['May', 62], ['Jun', 65],
  ['Jul', 67], ['Aug', 68], ['Sept', 70], ['Oct', 72], ['Nov', 75], ['Dec', 75],
]

export const attention = [
  { n: 4, title: 'Urgent support tickets', sub: 'High priority and still open', tone: 'red', to: '/support' },
  { n: 2, title: 'Subscription payments failed', sub: 'Autopay did not go through', tone: 'red', to: '/subscriptions' },
  { n: 5, title: 'Tenants with overdue rent', sub: 'Past their due date this month', tone: 'red', to: '/tenants' },
  { n: 5, title: 'Owners likely to cancel', sub: '₹4,995/mo at risk. Call them this week', tone: 'orange', to: '/owner-health' },
  { n: 3, title: 'Deposit refunds overdue', sub: 'Tenants moved out and are still waiting', tone: 'orange', to: '/rent' },
  { n: 3, title: 'Enquiries with no owner reply', sub: 'Waiting more than 24 hours', tone: 'yellow', to: '/leads' },
  { n: 3, title: 'Bookings waiting for owner', sub: 'Token paid, owner has not confirmed', tone: 'yellow', to: '/leads' },
  { n: 6, title: 'Prospect owners waiting for a call', sub: 'Signed up on the website, not contacted yet', tone: 'yellow', to: '/sales' },
]

export const funnel = [
  ['Owners signed up', 33],
  ['PGs listed', 38],
  ['Started free trial', 34],
  ['Paid at least once', 28],
  ['Paying now', 23],
]

export const trials = [
  { date: '4 Dec', pg: 'Tranquil Boys PG', owner: 'Charan Kulkarni', phone: '+91 84572 94587', left: 3 },
  { date: '7 Dec', pg: 'Orchid Co-living', owner: 'Venkatesh Desai', phone: '+91 75401 03616', left: 6 },
  { date: '12 Dec', pg: 'Tulasi Ladies PG', owner: 'Lokesh Shetty', phone: '+91 77805 12753', left: 11 },
  { date: '14 Dec', pg: 'Saptagiri Boys PG', owner: 'Gayathri Joshi', phone: '+91 85553 74219', left: 13 },
]

export const activity = [
  ['1 Dec, 10:11 pm', 'Sunny signed in', 'Sunny', 'AD-1'],
  ['1 Dec, 10:06 pm', 'Sunny signed out', 'Sunny', 'AD-1'],
  ['1 Dec, 10:06 pm', 'Sunny signed in', 'Sunny', 'AD-1'],
  ['1 Dec, 07:38 pm', 'Ravi Teja approved listing', 'Tulasi Ladies PG', 'PG-TPT-004'],
  ['1 Dec, 04:38 pm', 'Meghana resolved ticket', 'Owner asked about bed limit', 'TKT-1066'],
  ['1 Dec, 12:38 pm', 'Kiran Kumar retried subscription charge', 'Sunrise Co-living', 'SUB-TPT-010'],
  ['1 Dec, 01:38 am', 'Ravi Teja approved tenant ID', 'Manoj Joshi', 'TN-10041'],
]
