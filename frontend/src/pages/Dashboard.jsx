import React, { useEffect, useState } from 'react'
import api from '../lib/api'
import '../pages/app.css'

const Dashboard = () => {
  const [me, setMe] = useState(null)
  const [form, setForm] = useState({ username: '', email: '' })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const [city, setCity] = useState('London')
  const [weather, setWeather] = useState(null)
  const [weatherError, setWeatherError] = useState('')
  const [weatherLoading, setWeatherLoading] = useState(false)

  const [activityLoading, setActivityLoading] = useState(false)
  const [activityError, setActivityError] = useState('')
  const [activities, setActivities] = useState([])

  // Load current user
  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get('/api/me')
        setMe(data)
        setForm({ username: data.username, email: data.email })
        await fetchActivity()
      } catch (e) {
        setError('Session expired. Please log in again.')
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  const fetchActivity = async () => {
    setActivityLoading(true)
    setActivityError('')
    try {
      const { data } = await api.get('/api/activity')
      setActivities(data.items || [])
    } catch (err) {
      setActivityError('Failed to load activity.')
    } finally {
      setActivityLoading(false)
    }
  }

  const onChange = (e) => {
    const { name, value } = e.target
    setForm((f) => ({ ...f, [name]: value }))
  }

  const onSave = async (e) => {
    e.preventDefault()
    setError('')
    setMessage('')
    setSaving(true)
    try {
      await api.put('/api/me', {
        username: form.username.trim(),
        email: form.email.trim().toLowerCase(),
      })
      const { data } = await api.get('/api/me')
      setMe(data)
      setForm({ username: data.username, email: data.email })
      setMessage('Profile updated ✅')
    } catch (err) {
      setError(err.response?.data?.error || 'Update failed. Try again.')
    } finally {
      setSaving(false)
    }
  }

  const onLogout = () => {
    localStorage.removeItem('token')
    window.location.href = '/login'
  }

  const onFetchWeather = async (e) => {
    e.preventDefault()
    setWeatherError('')
    setWeather(null)
    setWeatherLoading(true)
    try {
      const { data } = await api.get('/api/weather', {
        params: { city: city.trim() },
      })
      setWeather(data)
      await fetchActivity()
    } catch (err) {
      setWeatherError(err.response?.data?.error || 'Failed to fetch weather.')
    } finally {
      setWeatherLoading(false)
    }
  }

  if (loading) {
    return <div className="login-container"><p>Loading…</p></div>
  }

  if (error) {
    return (
      <div className="login-container">
        <p className="error-message">{error}</p>
        <button className="btn" onClick={onLogout}>Go to Login</button>
      </div>
    )
  }

  return (
    <div className="reg-container">
      <h2>Dashboard</h2>

      <div style={{ marginBottom: 16 }}>
        <p><b>User ID:</b> {me.id}</p>
        <p><b>Joined:</b> {me.created_at ? new Date(me.created_at).toLocaleString() : '—'}</p>
      </div>

      <form onSubmit={onSave}>
        <div className="input-group">
          <label htmlFor="username">Username</label>
          <input
            id="username"
            name="username"
            value={form.username}
            onChange={onChange}
            required
          />
        </div>

        <div className="input-group">
          <label htmlFor="email">Email</label>
          <input
            id="email"
            name="email"
            type="email"
            value={form.email}
            onChange={onChange}
            required
          />
        </div>

        {error && <p className="error-message">{error}</p>}
        {message && <p style={{ textAlign: 'center' }}>{message}</p>}

        <button className="btn" type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Save'}
        </button>
      </form>

      <hr style={{ margin: '24px 0' }} />

      <h3>Weather</h3>
      <form onSubmit={onFetchWeather} style={{ marginBottom: 16 }}>
        <div className="input-group">
          <label htmlFor="city">City</label>
          <input
            id="city"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="e.g. London"
          />
        </div>
        {weatherError && <p className="error-message">{weatherError}</p>}
        <button className="btn" type="submit" disabled={weatherLoading}>
          {weatherLoading ? 'Fetching…' : 'Fetch Current Weather'}
        </button>
      </form>

      {weather && (
        <div style={{ marginBottom: 24 }}>
          <p><b>Location:</b> {weather.city_name}, {weather.country_code}</p>
          <p><b>Temperature:</b> {weather.temp} °C</p>
          <p><b>Description:</b> {weather.description}</p>
          <p><b>Observed at:</b> {weather.ob_time}</p>
        </div>
      )}

      <hr style={{ margin: '24px 0' }} />

      <h3>Your Activity</h3>
      {activityLoading && <p>Loading activity…</p>}
      {activityError && <p className="error-message">{activityError}</p>}
      {!activityLoading && !activityError && activities.length === 0 && (
        <p>No activity yet. Try fetching weather.</p>
      )}
      {!activityLoading && activities.length > 0 && (
        <div style={{ maxHeight: 240, overflowY: 'auto' }}>
          <table style={{ width: '100%', fontSize: 14 }}>
            <thead>
              <tr>
                <th align="left">Time</th>
                <th align="left">Action</th>
                <th align="left">City</th>
                <th align="left">Temp</th>
              </tr>
            </thead>
            <tbody>
              {activities.map((a) => (
                <tr key={a.id}>
                  <td>{a.created_at ? new Date(a.created_at).toLocaleString() : '—'}</td>
                  <td>{a.action}</td>
                  <td>{a.details?.city || '-'}</td>
                  <td>{a.details?.temp ?? '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="auth-footer" style={{ marginTop: 16 }}>
        <button className="btn" onClick={onLogout}>Logout</button>
      </div>
    </div>
  )
}

export default Dashboard
