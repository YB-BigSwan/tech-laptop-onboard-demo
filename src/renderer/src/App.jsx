/* eslint-disable no-unused-vars */
import { useState, useEffect, useRef } from 'react'
import AnsiToHtml from 'ansi-to-html'
import './App.css'

const convert = new AnsiToHtml({
  fg: '#ecf0f1',
  bg: '#1a252f',
  newline: false,
  escapeXML: true,
  stream: false
})

const progressSteps = [
  { title: 'Step 1', status: 'Checking git installation...' },
  { title: 'Step 2', status: 'Cloning repository...' },
  { title: 'Step 3', status: 'Installing Homebrew...' },
  { title: 'Step 4', status: 'Installing packages...' },
  { title: 'Step 5', status: 'Installing applications...' },
  { title: 'Step 6', status: 'Configuring environment...' },
  { title: 'Step 7', status: 'Setup complete!' }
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

  // Listen for log output
  useEffect(() => {
    const handleLogOutput = (data) => {
      setLogs((prev) => [...prev, data])

      const logLower = data.toLowerCase()

      if (logLower.includes('cloning') || logLower.includes('clone')) {
        setCurrentStep((prev) => {
          if (prev < 1) {
            if (prev === 0) updateStepState(0, 'complete', 'Complete')
            updateStepState(1, 'in-progress', progressSteps[1].status)
            return 1
          }
          return prev
        })
      } else if (logLower.includes('homebrew')) {
        setCurrentStep((prev) => {
          if (prev < 2) {
            if (prev === 1) updateStepState(1, 'complete', 'Complete')
            updateStepState(2, 'in-progress', progressSteps[2].status)
            return 2
          }
          return prev
        })
      } else if (logLower.includes('installing') || logLower.includes('install:')) {
        setCurrentStep((prev) => {
          if (prev < 4) {
            if (prev === 2) updateStepState(2, 'complete', 'Complete')
            if (prev === 3) updateStepState(3, 'complete', 'Complete')
            updateStepState(4, 'in-progress', progressSteps[4].status)
            return 4
          }
          return prev
        })
      } else if (logLower.includes('configuring') || logLower.includes('setup')) {
        setCurrentStep((prev) => {
          if (prev < 5) {
            if (prev === 4) updateStepState(4, 'complete', 'Complete')
            updateStepState(5, 'in-progress', progressSteps[5].status)
            return 5
          }
          return prev
        })
      }
    }

    window.electronAPI.onLogOutput(handleLogOutput)
  }, [])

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
            setStatusMessage('Please complete the installation and restart this app')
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

      for (let i = 1; i < progressSteps.length; i++) {
        updateStepState(i, 'complete', 'Complete')
      }

      setStatusMessage('✓ Setup completed successfully!')
      setShowStatus(true)
    } catch (error) {
      if (currentStep >= 0) {
        updateStepState(currentStep, 'failed', 'Failed')
      }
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
            onKeyPress={(e) => e.key === 'Enter' && !isRunning && handleStart()}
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
              logs go here with ansi to html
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
