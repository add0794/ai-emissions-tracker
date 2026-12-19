// Known tools. First match on "vendor description" wins, so specific entries come before broad ones.
// kind: ai   = generative AI is the product (100% of spend is AI)
//       feat = a bigger product with generative AI features (needs a decision unless aiShare is known)
//       no   = no generative AI (left out, with reason)
//       fee  = platform fee only: its AI runs on the client's own API keys, counted there
// usage: pattern on a usage file's name + header line, to suggest which tool it belongs to.
const CHAT = 'Hosted chat and productivity assistants', DEV = 'Hosted developer tools',
  API = 'First-party LLM API', CLOUD = 'Cloud-mediated LLM API', NONE = 'Not AI';
export const REASON = {
  no: 'No generative AI',
  ml: 'Machine learning only, no generative AI',
  fee: 'Platform fee only: its AI runs on your own API keys, counted there',
  feat: 'Has generative AI features: decide whether staff use them',
};

const SPECIFIC = [
  { id: 'greenpt', name: 'GreenPT', vendor: 'GreenPT', channel: CHAT, kind: 'ai', match: /greenpt/i,
    defaultRegion: 'country:FR', regionNote: 'Runs in France by default: GreenPT says its platform is hosted by Scaleway in Paris (code models in Helsinki, Finland). greenpt.com/sustainability, Dec 2026' },
  { id: 'claude-pro', name: 'Claude Pro or Max (individual)', vendor: 'Anthropic', channel: CHAT, kind: 'ai', provider: 'hyperscaler', match: /claude.*\b(pro|max)\b/i },
  { id: 'claude-team', name: 'Claude (Team or Enterprise plan)', vendor: 'Anthropic', channel: CHAT, kind: 'ai', provider: 'hyperscaler', match: /claude.*(team|enterprise)\b|claude\.ai/i, usage: /team|claude.?code|chat/i },
  { id: 'anthropic-api', name: 'Anthropic API', vendor: 'Anthropic', channel: API, kind: 'ai', provider: 'hyperscaler', match: /anthropic|claude api/i, usage: /anthropic.*api|console|api.*anthropic/i },
  { id: 'chatgpt-team', name: 'ChatGPT (Team, Business or Enterprise)', vendor: 'OpenAI', channel: CHAT, kind: 'ai', match: /chatgpt (team|business|enterprise)/i },
  { id: 'chatgpt-plus', name: 'ChatGPT Plus or Pro (individual)', vendor: 'OpenAI', channel: CHAT, kind: 'ai', match: /chatgpt/i },
  { id: 'azure-openai', name: 'Azure OpenAI', vendor: 'Microsoft', channel: CLOUD, kind: 'ai', provider: 'hyperscaler', match: /azure (openai|ai)/i, usage: /azure/i },
  { id: 'perplexity-api', name: 'Perplexity API', vendor: 'Perplexity', channel: API, kind: 'ai', match: /perplexity api|sonar api/i },
  { id: 'openai-api', name: 'OpenAI API', vendor: 'OpenAI', channel: API, kind: 'ai', provider: 'hyperscaler', match: /openai/i, usage: /openai/i },
  { id: 'm365-copilot', name: 'Microsoft 365 Copilot', vendor: 'Microsoft', channel: CHAT, kind: 'ai', match: /(microsoft|m)\s?365 copilot|copilot (pro|studio)|microsoft copilot/i },
  { id: 'github-copilot', name: 'GitHub Copilot', vendor: 'GitHub (Microsoft)', channel: DEV, kind: 'ai', match: /copilot/i },
  { id: 'github', name: 'GitHub (no Copilot)', vendor: 'GitHub', kind: 'no', reason: 'No generative AI on this plan', match: /github/i },
  { id: 'microsoft-365', name: 'Microsoft 365', vendor: 'Microsoft', kind: 'feat', match: /microsoft 365|office 365|\bm365\b|microsoft teams/i },
  { id: 'bedrock', name: 'Amazon Bedrock', vendor: 'Amazon Web Services', channel: CLOUD, kind: 'ai', provider: 'hyperscaler', match: /bedrock/i, usage: /bedrock|cloudwatch|inputtokencount/i },
  { id: 'amazon-q', name: 'Amazon Q', vendor: 'Amazon Web Services', channel: DEV, kind: 'ai', match: /amazon q\b/i },
  { id: 'aws', name: 'Amazon Web Services (hosting)', vendor: 'Amazon Web Services', kind: 'no', reason: 'Cloud hosting, not generative AI', match: /amazon web services|\baws\b|\bec2\b/i },
  { id: 'azure', name: 'Microsoft Azure (hosting)', vendor: 'Microsoft', kind: 'no', reason: 'Cloud hosting, not generative AI', match: /azure/i },
  { id: 'vertex', name: 'Google Vertex AI / Gemini API', vendor: 'Google', channel: CLOUD, kind: 'ai', provider: 'hyperscaler', match: /vertex|gemini api|ai studio/i, usage: /vertex|gemini/i },
  { id: 'gemini-app', name: 'Google Gemini (AI Pro / Advanced)', vendor: 'Google', channel: CHAT, kind: 'ai', match: /gemini (advanced|pro|ultra)|google ai (pro|ultra)|google one ai/i },
  { id: 'google-ads', name: 'Google Ads', vendor: 'Google', kind: 'no', reason: REASON.ml, match: /google ads|adwords/i },
  { id: 'google-cloud', name: 'Google Cloud (hosting)', vendor: 'Google', kind: 'no', reason: 'Cloud hosting, not generative AI', match: /google cloud|\bgcp\b/i },
  { id: 'google-workspace', name: 'Google Workspace (Gemini)', vendor: 'Google', kind: 'feat', match: /google workspace|g suite|gemini/i },
  { id: 'mistral-api', name: 'Mistral (API or Le Chat)', vendor: 'Mistral AI', channel: API, kind: 'ai', match: /mistral/i, usage: /mistral/i },
  { id: 'readai', name: 'Read.ai', vendor: 'Read AI', channel: CHAT, kind: 'ai', match: /read\.?\s?ai/i },
  { id: 'copy-ai', name: 'Copy.ai', vendor: 'Copy.ai', channel: CHAT, kind: 'ai', match: /copy\.ai/i },
  { id: 'notion', name: 'Notion (Notion AI)', vendor: 'Notion', kind: 'feat', aiShare: 0.5, shareNote: 'Price gap: Business $24 with AI vs Plus $12', match: /notion/i },
  { id: 'airtable', name: 'Airtable (AI fields)', vendor: 'Airtable', kind: 'feat', aiShare: 0.25, shareNote: 'Estimate: no price gap published', match: /airtable/i },
  { id: 'dropbox-sign', name: 'Dropbox Sign', vendor: 'Dropbox', kind: 'no', match: /dropbox sign|hellosign/i },
  { id: 'adobe-sign', name: 'Adobe Acrobat Sign', vendor: 'Adobe', kind: 'no', match: /adobe sign|acrobat sign/i },
  { id: 'linkedin-sales-navigator', name: 'LinkedIn Sales Navigator', vendor: 'LinkedIn', kind: 'feat', match: /sales navigator/i },
  { id: 'squarespace-domains', name: 'Squarespace Domains', vendor: 'Squarespace', kind: 'no', match: /google domains|squarespace domains/i },
  { id: 'make', name: 'Make', vendor: 'Make', kind: 'fee', match: /make\.com|integromat/i },
];

// Bulk list: one tool per line, "Name" or "Name | regex" when the name alone would match too much or too little.
const BULK = {
  'ai:chat': `Perplexity
Otter.ai | otter\\.?ai
Fireflies.ai | fireflies
Fathom | fathom
tl;dv | tl;?dv
Avoma
Grain | grain\\.com|\\bgrain (business|pro)
Wispr Flow | wispr
Jasper | jasper\\.?ai|\\bjasper\\b
Writer.com | writer\\.com|\\bwriter (team|enterprise)
Grammarly
QuillBot
Wordtune
DeepL
Midjourney
Runway | runwayml|runway (ml|standard|pro)
ElevenLabs | eleven\\s?labs
Synthesia
HeyGen
Suno
Leonardo.ai | leonardo\\.?ai
Ideogram
Stability AI
Murf | murf\\.?ai
Speechify
Gamma | gamma\\.app|\\bgamma (plus|pro)
Tome | tome\\.app
Beautiful.ai | beautiful\\.ai
Poe | poe\\.com
You.com | you\\.com
Consensus | consensus\\.app
Elicit | elicit\\.(com|org)
Scite | scite\\.ai
Harvey | harvey\\.ai
Spellbook | spellbook
Hebbia
Glean | \\bglean\\b
Dust | dust\\.tt
Lindy | lindy\\.ai
Relevance AI
Ada | ada\\.cx|ada support
Sierra | sierra\\.ai
Decagon
Character.ai | character\\.ai
xAI Grok | \\bgrok\\b|x\\.ai
DeepSeek
Pi AI | pi\\.ai
Mem | mem\\.ai
Krisp
Superhuman AI | superhuman ai
Jenni AI | jenni
Rewind | rewind\\.ai|limitless\\.ai
NotebookLM`,
  'ai:dev': `Cursor | cursor|anysphere
Windsurf | windsurf|codeium
Tabnine
Replit
Lovable
Bolt.new | bolt\\.new|stackblitz
Sourcegraph Cody | sourcegraph|\\bcody\\b
JetBrains AI | jetbrains ai
Devin | devin|cognition labs
Phind
Warp | warp\\.dev|\\bwarp (pro|team)
Codex | openai codex`,
  'ai:api': `Cohere
Groq | \\bgroq\\b
Together AI | together\\.ai|together ai
Fireworks AI | fireworks\\.ai|fireworks ai
Replicate
OpenRouter
Hugging Face | hugging\\s?face
Voyage AI | voyage\\s?ai
AssemblyAI | assembly\\s?ai
Deepgram`,
  feat: `Slack
Zoom
Asana
Monday.com | monday\\.com
ClickUp
Atlassian | atlassian|\\bjira\\b|confluence|trello|loom
Linear | linear\\.app|\\blinear (standard|plus|business)
Miro
Figma
Canva
Adobe Creative Cloud | creative cloud|adobe firefly|photoshop|illustrator|premiere|\\badobe cc\\b
Adobe Acrobat | acrobat|adobe document cloud
Adobe Express
Dropbox
Box | \\bbox\\.com|\\bbox (business|enterprise)
Descript
HubSpot
Salesforce | salesforce|einstein|agentforce
Zendesk
Intercom
Freshworks | freshdesk|freshworks|freshsales|freshservice
Zoho
Pipedrive
Close CRM | close\\.com|close\\.io
Gong | \\bgong\\b
Outreach | outreach\\.io
Salesloft
Apollo.io | apollo\\.io
ZoomInfo
Lemlist
Mailchimp | mailchimp|intuit mailchimp
Klaviyo
Constant Contact
Hootsuite
Sprout Social
Buffer | buffer\\.com|\\bbuffer (essentials|team)
Semrush
Ahrefs
Webflow
Wix
Squarespace
WordPress.com | wordpress
Shopify
Framer
Coda | coda\\.io
Evernote
Todoist
Smartsheet
Wrike
Mural
Lucid | lucidchart|lucidspark|lucid software
Whimsical
Pitch | pitch\\.com
Prezi
Typeform
SurveyMonkey | surveymonkey|momentive
Qualtrics
Looker
Databricks
Snowflake
GitLab
Postman
Datadog
Sentry
Vercel
Cloudflare
Retool
Bubble | bubble\\.io
Webex
RingCentral
Dialpad
Aircall
Front | front\\.com|frontapp
Help Scout
Gorgias
Superhuman
DocuSign
PandaDoc
Rippling
Workday
Lattice
Culture Amp
Greenhouse
Lever | lever\\.co
Ashby | ashbyhq
Vanta
Drata
CrowdStrike
Shutterstock
Vimeo
Otter for Teams | otter teams
Calendar AI | reclaim\\.ai|motion\\.app|clockwise
Craft | craft\\.do
Obsidian
Raycast
Arc Browser | arc browser|browser company
Tableau`,
  ml: `QuickBooks | quickbooks|intuit
Xero
Google Analytics
Meta Ads | facebook ads|meta ads|meta platforms
LinkedIn Ads | linkedin ads|linkedin marketing
Microsoft Ads | bing ads|microsoft advertising
Expensify
Ramp | ramp\\.com|\\bramp (card|plus)
Brex
Bill.com | bill\\.com|\\bbill (spend|ap)
NetSuite
Sage | \\bsage (intacct|50|accounting)
FreshBooks
Stripe
Bitly`,
  no: `Calendly
Gusto
ADP
Paychex
Deel
Remote.com | remote\\.com
Justworks
TriNet
BambooHR
1Password
LastPass
Bitwarden
Okta
GoDaddy
Namecheap
Supabase
Heroku
DigitalOcean
Netlify
Render | render\\.com
Fly.io | fly\\.io
Mailgun
SendGrid
Postmark
Twilio
PayPal
Wise | wise\\.com|transferwise
Carta
Kandji
Jamf
SentinelOne
Malwarebytes
Backblaze
Hubstaff
Toggl
Harvest | getharvest|harvest (pro|time)
Clockify
Doodle
Eventbrite
Luma | lu\\.ma|luma events
Teachable
Kajabi
Thinkific
Udemy
Coursera
LinkedIn Learning
LinkedIn Premium | linkedin (premium|recruiter)
Indeed
Upwork
Fiverr
WeWork
Regus | regus|iwg
Verizon
AT&T | at&t|\\batt\\b
Comcast | comcast|xfinity
T-Mobile | t-mobile
Apple | apple\\.com|icloud|apple (business|store)
Amazon purchases | amazon\\.com|amazon marketplace|amzn mktp
Staples
Uber | \\buber\\b
Lyft
Delta Air Lines | delta air
United Airlines | united air
American Airlines
Southwest Airlines | southwest
Airbnb
Marriott
Hilton
Hyatt
Expedia
Navan | navan|tripactions
SAP Concur | concur
Getty Images
Unsplash
Envato
Adobe Stock
Spotify
Audible
Netflix
Basecamp
Dashlane
NordVPN | nordvpn|nordlayer
ExpressVPN
Cloudinary
Algolia
Pinecone
Weights & Biases | weights ?& ?biases|wandb
Bluehost
SiteGround
WP Engine | wp engine|wpengine
Typekit | adobe fonts|typekit
Hotjar
Mixpanel
Amplitude
Segment | segment\\.(com|io)`,
  fee: `Zapier
n8n
Clay | \\bclay\\b|clay labs
Pipedream
Workato
Tray.io | tray\\.io
Relay.app | relay\\.app`,
};

const CHANNEL = { 'ai:chat': CHAT, 'ai:dev': DEV, 'ai:api': API };
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const words = s => new RegExp(`\\b${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*')}\\b`, 'i');

const fromBulk = Object.entries(BULK).flatMap(([group, text]) => text.split('\n').map(line => {
  const [name, pattern] = line.split(' | ').map(s => s.trim());
  const kind = group.startsWith('ai') ? 'ai' : group === 'ml' ? 'no' : group;
  return { id: slug(name), name, vendor: name, kind, channel: CHANNEL[group] ?? (kind === 'feat' ? CHAT : NONE),
    reason: group === 'ml' ? REASON.ml : undefined, match: pattern ? new RegExp(pattern, 'i') : words(name) };
}));

export const LIBRARY = [...SPECIFIC, ...fromBulk].map(t => ({ channel: t.kind === 'feat' ? CHAT : NONE, ...t }));
export const byId = Object.fromEntries(LIBRARY.map(t => [t.id, t]));
const norm = s => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const byName = new Map(LIBRARY.map(t => [norm(t.name), t]));
// Pattern match first (specific entries win), then an exact tool name in the vendor or description column.
export const classify = (vendor, desc = '') =>
  LIBRARY.find(t => t.match.test(`${vendor} ${desc}`)) ?? byName.get(norm(vendor)) ?? byName.get(norm(desc)) ?? null;
export const guessUsageTool = text => LIBRARY.find(t => t.usage?.test(text))?.id ?? null;
