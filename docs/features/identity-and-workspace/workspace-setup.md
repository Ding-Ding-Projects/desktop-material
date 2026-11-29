# Set up your workspace

## Desktop

After completing the welcome flow, use **Workspace setup** to configure your workspace. Open **Workspace setup** from the command palette at any time to resume or revisit it.

1. Open account settings and sign in, or skip the step to work locally.
2. Clone a repository, or skip this step. When the clone dialog closes, the wizard shows the current workspace repository count.
3. Keep the current theme or open Appearance settings to change it.
4. Review your account count, repository count, and active theme. Choose **Open workspace** to finish.

**Back** revisits an earlier step. **Save and exit** or **Escape** saves the position and returns you to the workspace. An unfinished setup resumes on the next launch. Finishing clears the saved position. Closing an account or clone dialog leaves the wizard on the same step, including after cancellation.

Progress stays in the local profile. Sign-in, cloning, and appearance changes use their existing settings and dialogs. The wizard stores its step number and completion flag separately from credentials and repository data.
## Linux terminal

Terminal setup has three steps. Review optional preferences, open or clone a
repository, then review the result and choose **Open workspace**. **Next**
skips an optional action without changing its settings. **Back** revisits an
earlier step. **Save and exit** or **Escape** leaves the current step ready to
resume. Opening Settings keeps your current step. Return through **Workspace
setup** in the command palette.

The terminal wizard uses its existing repository dialogs and reflects whether
a repository is open on the review step. An unsuccessful or canceled action
returns to the repository step. Progress is stored in the local state
directory independently from repository data, and a launch with restored
repositories can still resume an unfinished setup. Starting with an explicit
repository argument takes you directly to that repository.
