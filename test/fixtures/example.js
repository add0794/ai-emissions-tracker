// Harbor & Pine Studio, a made-up design studio, for the whole of 2026.
// The same files are in test/samples/ as CSVs (and the spend file as Excel), to drag into the app for demos.
// Yearly plans are as paid (the app spreads them over the period).
export const period = { start: '2026-01-01', end: '2026-12-31' };

export const files = [
  { name: 'example-spend.csv', text: `Date,Vendor,Description,Amount (USD)
2026-12-31,Anthropic,Claude Team plan (12 seats),5400
2026-12-31,GitHub,Copilot Business (4 seats),912
2026-12-31,GitHub,GitHub Team,192
2026-12-31,OpenAI,ChatGPT Team (5 seats),1800
2026-12-31,Otter.ai,Otter Business (6 seats),1440
2026-04-01,Perplexity,Perplexity Pro (yearly plan),240
2026-12-31,Anthropic,API usage,96.40
2026-12-31,OpenAI,API usage,212.75
2026-12-31,Amazon Web Services,Amazon Bedrock,130.20
2026-12-31,Amazon Web Services,EC2 and hosting,1500
2026-12-31,Notion,Notion Business (20 seats),4800
2026-02-01,Airtable,Airtable Team (yearly plan),600
2026-12-31,Staff expenses,"ChatGPT Plus (personal, expensed)",240
2026-12-31,Zapier,Zapier Professional,480
2026-12-31,Calendly,Calendly Teams,96
2026-12-31,Intuit,QuickBooks Online,360
` },
  // Claude admin console: last 120 days only, so the app scales it to the full year.
  { name: 'claude-team-usage.csv', text: `usage_date_utc,product,model,usage_input_tokens_no_cache,usage_input_tokens_cache_read,usage_input_tokens_cache_write_5m,usage_output_tokens
2026-09-03,Chat,claude-sonnet,12000000,150000000,0,2100000
2026-12-31,Chat,claude-sonnet,12000000,150000000,0,2100000
2026-09-03,Claude Code,claude-opus,90000000,2400000000,0,9800000
2026-12-31,Claude Code,claude-opus,90000000,2400000000,0,9800000
` },
  { name: 'anthropic-api-usage.csv', text: `usage_date_utc,api_key,model,usage_input_tokens_no_cache,usage_input_tokens_cache_read,usage_input_tokens_cache_write_5m,usage_output_tokens
2026-01-01,design-brief-drafts,claude-sonnet-5-5,14000000,22000000,3100000,3600000
2026-12-31,support-triage,claude-haiku-5-5,5200000,3800000,0,610000
` },
  { name: 'openai-usage.csv', text: `date,project,model,input_tokens,input_cached_tokens,output_tokens
2026-01-01,proposal-writer,gpt-4.1,82000000,21000000,4900000
2026-12-31,image-captions,gpt-4.1,3100000,700000,520000
` },
  { name: 'bedrock-cloudwatch.csv', text: `Timestamp,ModelId,InputTokenCount,OutputTokenCount
2026-01-01T00:00:00Z,anthropic.claude-sonnet-5-5,41000000,2300000
2026-12-31T00:00:00Z,amazon.titan-embed-text-v2,11800000,0
` },
];
