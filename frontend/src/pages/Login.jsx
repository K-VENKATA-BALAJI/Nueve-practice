import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../lib/api'
import '../pages/app.css'

const Login = () => {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      // 🔹 Send login credentials to Tornado backend
      const { data } = await api.post('/api/login', { username, password })

      // 🔹 Save JWT token from backend to localStorage
      localStorage.setItem('token', data.token)

      // 🔹 Redirect to dashboard (force page reload)
      window.location.href = '/dashboard'
    } catch (err) {
      if (err.response && err.response.status === 401) {
        setError('Invalid username or password')
      } else if (err.response && err.response.data?.error) {
        setError(err.response.data.error)
      } else {
        setError('Network or server error. Please try again later.')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="login-container">
      <h2>Member Login</h2>
      <form onSubmit={handleSubmit}>
        {/* Username */}
        <div className="input-group">
          <label htmlFor="username">Username</label>
          <input
            type="text"
            id="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
          />
        </div>

        {/* Password */}
        <div className="input-group">
          <label htmlFor="password">Password</label>
          <input
            type="password"
            id="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>

        {/* Error Message */}
        {error && <p className="error-message">{error}</p>}

        {/* Submit Button */}
        <button type="submit" className="btn" disabled={loading}>
          {loading ? 'Logging in…' : 'Log In'}
        </button>
      </form>

      {/* Forgot password link (optional) */}
      {/*<p className="forgot-password">
        <a href="#">Forgot Password?</a>
      </p>*/}

      {/* Footer link to register */}
      <div className="auth-footer">
        <p>
          Don’t have an account?{' '}
          <Link to="/register" className="link">
            Sign up
          </Link>
        </p>
      </div>
    </div>
  )
}

export default Login
