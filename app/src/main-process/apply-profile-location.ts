import { app, dialog } from 'electron'
import { applyProfileLocation, useOriginalProfile } from './profile-location'

try {
  applyProfileLocation()
} catch (error) {
  const answer = dialog.showMessageBoxSync({
    type: 'error',
    title: 'Profile folder unavailable',
    message: String(error),
    detail: 'Exit to reconnect the folder, or open the retained original profile. Choosing the original profile preserves the other folder and its files.',
    buttons: ['Exit', 'Use original profile'],
    defaultId: 0,
    cancelId: 0,
  })
  if (answer === 1) {
    useOriginalProfile()
  } else {
    app.exit(1)
  }
}
