import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import api from '../lib/api'
import '../pages/app.css'

const Register = () => {
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const navigate = useNavigate()

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    // Basic validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(email)) {
      setError('Please enter a valid email address.')
      return
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match!')
      return
    }

    try {
      setLoading(true)
      // 🔹 Send registration data to Tornado backend
      const response = await api.post('/api/register', {
        username: username.trim(),
        email: email.trim().toLowerCase(),
        password,
      })

      if (response.status === 201) {
        alert('Registration successful! Please log in.')
        navigate('/login')
      }
    } catch (err) {
      if (err.response && (err.response.status === 409 || err.response.status === 400)) {
        setError(err.response.data?.error || 'User already exists.')
      } else {
        setError('Registration failed. Please try again later.')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="reg-container">
      <form onSubmit={handleSubmit}>
        <h2>Create Account</h2>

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

        {/* Email */}
        <div className="input-group">
          <label htmlFor="email">Email</label>
          <input
            type="email"
            id="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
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

        {/* Confirm Password */}
        <div className="input-group">
          <label htmlFor="confirmPassword">Confirm Password</label>
          <input
            type="password"
            id="confirmPassword"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
          />
        </div>

        {/* Error message */}
        {error && <p className="error-message">{error}</p>}

        {/* Submit */}
        <button type="submit" className="btn" disabled={loading}>
          {loading ? 'Registering…' : 'Register'}
        </button>
      </form>

      <div className="auth-footer">
        <p>
          Already have an account?{' '}
          <Link to="/login" className="link">
            Log in
          </Link>
        </p>
      </div>
    </div>
  )
}

export default Register
