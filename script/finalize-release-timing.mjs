import { execFileSync } from 'node:child_process'
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { setTimeout } from 'node:timers/promises'

const [mode, notesPath, publishStep] = process.argv.slice(2)
const pending = 'Workflow timing unavailable. Exact GitHub Actions timestamps have not been verified.'
const secondsUtc = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/

function validTimestamp(value) {
  if (typeof value !== 'string' || !secondsUtc.test(value)) {
    return false
  }
  const time = Date.parse(value)
  return Number.isFinite(time) && new Date(time).toISOString() === value.replace('Z', '.000Z')
}

function gh(args) {
  return execFileSync('gh', args, {
    encoding: 'utf8',
    maxBuffer: 8 * 1024 * 1024,
    timeout: 30000,
  })
}

function extractTiming({ jobs, total_count: count }, attempt) {
  if (!Array.isArray(jobs) || jobs.length !== count ||
      !jobs.every(job => job.run_attempt === attempt)) {
    return null
  }
  const started = jobs.map(job => job.started_at).filter(validTimestamp).sort()[0]
  const publishers = jobs.flatMap(job =>
    (job.steps ?? []).filter(step => step.name === publishStep)
  )
  const publisher = publishers[0]
  if (!started || publishers.length !== 1 || publisher.conclusion !== 'success' ||
      !validTimestamp(publisher.completed_at) || publisher.completed_at < started) {
    return null
  }
  const completed = publisher.completed_at
  const elapsed = (Date.parse(completed) - Date.parse(started)) / 1000
  const duration = [Math.floor(elapsed / 3600), Math.floor(elapsed % 3600 / 60), elapsed % 60]
    .map(value => String(value).padStart(2, '0'))
    .join(':')
  return { started, completed, duration }
}

if (mode === 'pending' && notesPath) {
  appendFileSync(notesPath, '\n\n## Workflow timing\n\n' + pending + '\n')
} else if (mode === 'finalize' && notesPath && publishStep) {
  const repository = process.env.GITHUB_REPOSITORY
  const run = process.env.GITHUB_RUN_ID
  const attempt = Number(process.env.GITHUB_RUN_ATTEMPT)
  const tag = process.env.RELEASE_TAG
  if (!repository || !run || !/^\d+$/.test(run) || !Number.isSafeInteger(attempt) || attempt < 1 || !tag) {
    throw new Error('Release workflow identity is missing or invalid.')
  }
  const endpoint = `repos/${repository}/actions/runs/${run}/attempts/${attempt}/jobs?per_page=100`
  let timing = null
  for (let index = 0; index < 6; index++) {
    try {
      timing = extractTiming(JSON.parse(gh(['api', endpoint])), attempt)
    } catch {
      // GitHub may not have published this step's metadata yet.
    }
    if (timing !== null) {
      break
    }
    if (index < 5) {
      await setTimeout(5000)
    }
  }
  if (timing === null) {
    throw new Error('Exact first-job or release-publication timing is unavailable. The published notes retain the unavailable status.')
  }

  const { started, completed, duration } = timing
  const lines = [
    `- Workflow started: \`${started}\``,
    `- Workflow completed: \`${completed}\``,
    `- Workflow duration: \`${duration}\``,
    `- [GitHub Actions run (attempt ${attempt})](https://github.com/${repository}/actions/runs/${run}/attempts/${attempt})`,
  ]
  const notes = readFileSync(notesPath, 'utf8')
  if (notes.split(pending).length !== 2) {
    throw new Error('Expected exactly one provisional timing record.')
  }
  writeFileSync(notesPath, notes.replace(pending, () => lines.join('\n')))
  gh(['release', 'edit', tag, '--repo', repository, '--notes-file', notesPath])
  const published = JSON.parse(gh(['release', 'view', tag, '--repo', repository, '--json', 'body']))
  if (typeof published.body !== 'string' || !lines.every(line => published.body.split(/\r?\n/).includes(line))) {
    throw new Error('The published release notes do not match the verified workflow timing.')
  }
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT,
      `workflow_started=${started}\nworkflow_completed=${completed}\nworkflow_duration=${duration}\n`)
  }
} else {
  throw new Error('Use pending <notes> or finalize <notes> <publication step>.')
}
