/* eslint-disable no-unused-vars */
import { useState, useEffect, useRef, useCallback } from 'react'
import AnsiToHtml from 'ansi-to-html'
import './App.css'

const convert = new AnsiToHtml({
  fg: '#cdd6f4', // text
  bg: '#181825', // mantle
  newline: false,
  escapeXML: true,
  stream: false,
  colors: [
    '#45475a', // 0 black    (surface1)
    '#f38ba8', // 1 red
    '#a6e3a1', // 2 green
    '#f9e2af', // 3 yellow
    '#89b4fa', // 4 blue
    '#cba6f7', // 5 magenta  (mauve)
    '#89dceb', // 6 cyan     (sky)
    '#bac2de', // 7 white    (subtext1)
    '#585b70', // 8 bright black  (surface2)
    '#f38ba8', // 9 bright red
    '#a6e3a1', // 10 bright green
    '#f9e2af', // 11 bright yellow
    '#89b4fa', // 12 bright blue
    '#cba6f7', // 13 bright magenta
    '#89dceb', // 14 bright cyan
    '#cdd6f4' // 15 bright white (text)
  ]
})

const progressSteps = [
  { title: 'Prerequisites', status: 'Checking git & cloning repo...' },
  { title: 'Homebrew', status: 'Setting up Homebrew...' },
  { title: 'CLI Packages', status: 'Installing CLI packages...' },
  { title: 'GUI Applications', status: 'Installing GUI applications...' },
  { title: 'Cloud & Shell', status: 'Setting up gcloud & Oh My Zsh...' },
  { title: 'Dotfiles & Extensions', status: 'Configuring dotfiles & VS Code...' },
  { title: 'Complete', status: 'Setup complete!' }
]

function App() {
  const [repoUrl, setRepoUrl] = useState('')
  const [isRunning, setIsRunning] = useState(false)
  const [logs, setLogs] = useState([])
  const [statusMessage, setStatusMessage] = useState('')
  const [showStatus, setShowStatus] = useState(false)
  const [steps, setSteps] = useState(
    progressSteps.map(() => ({ state: 'pending', status: 'Pending' }))
  )
  const [currentStep, setCurrentStep] = useState(-1)
  const logOutputRef = useRef(null)

  // Auto-scroll logs
  useEffect(() => {
    if (logOutputRef.current) {
      logOutputRef.current.scrollTop = logOutputRef.current.scrollHeight
    }
  }, [logs])

  // Helper to advance steps — marks all prior steps as complete
  const advanceToStep = useCallback((targetStep) => {
    setCurrentStep((prev) => {
      if (prev >= targetStep) return prev
      setSteps((prevSteps) => {
        const newSteps = [...prevSteps]
        // Complete all steps before the target
        for (let i = 0; i <= prev; i++) {
          if (i >= 0 && newSteps[i].state !== 'complete' && newSteps[i].state !== 'failed') {
            newSteps[i] = { state: 'complete', status: 'Complete' }
          }
        }
        // Set target as in-progress
        newSteps[targetStep] = {
          state: 'in-progress',
          status: progressSteps[targetStep].status
        }
        return newSteps
      })
      return targetStep
    })
  }, [])

  // Listen for log output with proper cleanup
  useEffect(() => {
    const handler = window.electronAPI.onLogOutput((data) => {
      setLogs((prev) => [...prev, data])

      const log = data.toString()

      // Step 0 (Prerequisites) is set by handleStart before bootstrap runs.

      // Step 1: Homebrew — script outputs "Step 1/7: Checking Homebrew"
      if (log.includes('Step 1/7')) {
        advanceToStep(1)
      }
      // Step 2: CLI packages — script outputs "Step 2/7: Installing CLI packages"
      if (log.includes('Step 2/7')) {
        advanceToStep(2)
      }
      // Step 3: GUI applications — script outputs "Step 3/7: Installing GUI applications"
      if (log.includes('Step 3/7')) {
        advanceToStep(3)
      }
      // Step 4: gcloud + Oh My Zsh — script outputs "Step 4/7" and "Step 5/7"
      if (log.includes('Step 4/7') || log.includes('Step 5/7')) {
        advanceToStep(4)
      }
      // Step 5: Dotfiles + VS Code extensions — script outputs "Step 6/7" and "Step 7"
      if (log.includes('Step 6/7') || log.includes('Step 7')) {
        advanceToStep(5)
      }
      // Step 6: Complete — script outputs "Setup Complete!"
      if (log.includes('Setup Complete!')) {
        advanceToStep(6)
      }
    })

    return () => {
      if (handler && window.electronAPI.removeLogOutput) {
        window.electronAPI.removeLogOutput(handler)
      }
    }
  }, [advanceToStep])

  const updateStepState = (stepIndex, state, statusText) => {
    setSteps((prev) => {
      const newSteps = [...prev]
      newSteps[stepIndex] = { state, status: statusText }
      return newSteps
    })
  }

  const resetSteps = () => {
    setSteps(progressSteps.map(() => ({ state: 'pending', status: 'Pending' })))
    setCurrentStep(-1)
  }

  const isValidUrl = (string) => {
    try {
      const url = new URL(string)
      return url.protocol === 'http:' || url.protocol === 'https:'
    } catch (_) {
      return false
    }
  }

  const handleStart = async () => {
    if (isRunning) return

    const trimmedUrl = repoUrl.trim()

    if (!trimmedUrl) {
      setStatusMessage('Please enter a repository URL')
      setShowStatus(true)
      return
    }

    if (!isValidUrl(trimmedUrl)) {
      setStatusMessage('Please enter a valid URL (must start with http:// or https://)')
      setShowStatus(true)
      return
    }

    setIsRunning(true)
    setShowStatus(false)
    setLogs([])
    resetSteps()

    try {
      updateStepState(0, 'in-progress', progressSteps[0].status)
      setCurrentStep(0)

      setLogs((prev) => [...prev, 'Checking for git installation...\n'])
      const gitCheck = await window.electronAPI.checkGit()

      if (!gitCheck.installed) {
        setStatusMessage('Git not installed. Installing Xcode Command Line Tools...')
        setShowStatus(true)
        setLogs((prev) => [
          ...prev,
          'Git is not installed. Installing Xcode Command Line Tools...\n\n'
        ])

        try {
          const installResult = await window.electronAPI.installGit()

          if (installResult.needsRestart) {
            updateStepState(0, 'failed', 'Needs restart')
            setStatusMessage('Please complete the installation and re-run')
            setShowStatus(true)
            setLogs((prev) => [...prev, '⚠️  Installation in progress\n'])
            setLogs((prev) => [
              ...prev,
              'Once the installation completes, please restart this app and try again.\n'
            ])
            return
          } else {
            setLogs((prev) => [...prev, '✓ Xcode Command Line Tools installed\n\n'])
            updateStepState(0, 'complete', 'Complete')
          }
        } catch (installError) {
          updateStepState(0, 'failed', 'Install failed')
          setStatusMessage('Failed to install Command Line Tools')
          setShowStatus(true)
          setLogs((prev) => [...prev, `ERROR: ${installError.message}\n`])
          setLogs((prev) => [...prev, '\nPlease install manually:\n'])
          setLogs((prev) => [...prev, '1. Open Terminal\n'])
          setLogs((prev) => [...prev, '2. Run: xcode-select --install\n'])
          setLogs((prev) => [...prev, '3. Restart this app after installation\n'])
          return
        }
      } else {
        setLogs((prev) => [...prev, '✓ Git is installed\n\n'])
        updateStepState(0, 'complete', 'Complete')
      }

      setLogs((prev) => [...prev, 'Checking for Homebrew installation...\n'])
      const brewCheck = await window.electronAPI.checkBrew()

      if (!brewCheck.installed) {
        setLogs((prev) => [...prev, 'Homebrew is not installed.\n'])
        setLogs((prev) => [...prev, 'The bootstrap script will install it automatically.\n\n'])
      } else {
        setLogs((prev) => [...prev, '✓ Homebrew is installed\n\n'])
      }

      updateStepState(1, 'in-progress', progressSteps[1].status)
      setCurrentStep(1)
      setStatusMessage('Running bootstrap script... This may take 15-30 minutes')
      setShowStatus(true)

      await window.electronAPI.runBootstrap(trimmedUrl)

      for (let i = 0; i < progressSteps.length; i++) {
        updateStepState(i, 'complete', 'Complete')
      }

      setStatusMessage('✓ Setup completed successfully!')
      setShowStatus(true)
    } catch (error) {
      setCurrentStep((prev) => {
        if (prev >= 0) {
          updateStepState(prev, 'failed', 'Failed')
        }
        return prev
      })
      setStatusMessage(`✗ Setup failed: ${error.message}`)
      setShowStatus(true)
      setLogs((prev) => [...prev, `\nFATAL ERROR: ${error.message}\n`])
    } finally {
      setIsRunning(false)
    }
  }

  return (
    <div className="app-container">
      <div className="sidebar">
        <div className="url-input-section">
          <input
            type="text"
            id="repoUrl"
            value={repoUrl}
            onChange={(e) => setRepoUrl(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && !isRunning && handleStart()}
            disabled={isRunning}
            placeholder="https://github.com/YB-BigSwan/tech-onboard-test-scripts"
            autoFocus
          />
          <button onClick={handleStart} disabled={isRunning} className="submit-button">
            <span className="material-icons">chevron_right</span>
          </button>
        </div>

        {showStatus && <div className="status-banner">{statusMessage}</div>}

        <div className="steps-container">
          {progressSteps.map((step, index) => (
            <div key={index} className="step" data-step={index}>
              <div className="step-indicator">
                <div className={`step-circle ${steps[index].state}`}></div>
              </div>
              <div className="step-content">
                <div className="step-title">{step.title}</div>
                <div className="step-status">{steps[index].status}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="log-panel">
        <div ref={logOutputRef} className="log-output">
          {logs.length === 0 ? (
            <span style={{ color: 'var(--ctp-overlay0)', fontStyle: 'italic' }}>
              Waiting for bootstrap to start...
            </span>
          ) : (
            logs.map((log, index) => (
              <span key={index} dangerouslySetInnerHTML={{ __html: convert.toHtml(log) }} />
            ))
          )}
        </div>
      </div>
    </div>
  )
}

export default App
