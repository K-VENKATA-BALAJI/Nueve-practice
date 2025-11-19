import React, { useState } from 'react'
import { Link } from 'react-router-dom';
import './app.css';
const Register = () => {
  const [username, setUsername] = useState('');
  const [mail,setMail] = useState('');
  const [password,setPassword] =useState('');
  const [cnfpass,setCnfpass]=useState('');
  const [error,setError]=useState('');


  
    const handleSub = (e) => {
  e.preventDefault();
  setError('');
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  
  if (!emailRegex.test(mail)) {
    setError('Please enter a valid email address.');
    return; 
  }
  if (password !== cnfpass) {
    setError("Passwords do not match!");
    return;
  }
  console.log('Register attempt with:', { username, mail, password });
  alert('Registration successful');
};
  return (
    <div>
      <div className='reg-container'>
        
        <form onSubmit={handleSub}>
          <h2>Register</h2>
          <div className='input-group'>
            
            <label htmlFor='username'>Username</label>
              <input
              type='text'
              id='username'
              value={username}
              onChange={(e)=> setUsername(e.target.value)}
              required
              />
            
          </div>
          
          <div className='input-group'>
            <label htmlFor='mail'>Mail</label>
              <input
              type='email'
              id='mail'
              value={mail}
              onChange={(e)=> setMail(e.target.value)}
              required
              />
            
          </div>
          <div className='input-group'>
            <label htmlFor='password'>Password</label>
              <input
              type='password'
              id='password'
              value={password}
              onChange={(e)=> setPassword(e.target.value)}
              required
              />
            
          </div>
          <div className='input-group'>
            <label htmlFor='cnfpass'>Confirm Password</label>
              <input
              type='password'
              id='cnfpass'
              value={cnfpass}
              onChange={(e)=> setCnfpass(e.target.value)}
              required
              />
          </div>
          {error && <p className="error-message">{error}</p>}
          <button type="submit" className="btn">
                    Register
          </button>
        </form>
        <div className="auth-footer">
          <p>Already have an account? <Link to="/login" className="link">Login</Link></p>
        </div>

      </div>
      
    </div>
  )
}

export default Register