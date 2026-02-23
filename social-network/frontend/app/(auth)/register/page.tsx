'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Eye, EyeOff } from 'lucide-react'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

// Current time from the server
const CURRENT_TIME = new Date('2025-02-26T23:39:41+03:00')

// Calculate min and max dates for the date input
const MAX_DATE = new Date(CURRENT_TIME)
MAX_DATE.setFullYear(MAX_DATE.getFullYear() - 16)
const MIN_DATE = new Date(CURRENT_TIME)
MIN_DATE.setFullYear(MIN_DATE.getFullYear() - 130)

const calculateAge = (birthDate: string): number => {
  const birth = new Date(birthDate)
  let age = CURRENT_TIME.getFullYear() - birth.getFullYear()
  const monthDiff = CURRENT_TIME.getMonth() - birth.getMonth()
  
  if (monthDiff < 0 || (monthDiff === 0 && CURRENT_TIME.getDate() < birth.getDate())) {
    age--
  }
  
  return age
}

export default function RegisterPage() {
  const router = useRouter()
  const [formData, setFormData] = useState({
    nickname: '',
    dateOfBirth: '',
    gender: '',
    firstname: '',
    lastname: '',
    email: '',
    password: '',
    confirmPassword: '',
    aboutMe: '',
    profileVisibility: 'public'
  })
  
  // Define character limits
  const LIMITS = {
    nickname: 30,
    email: 50,
    password: 20
  }
  const [avatar, setAvatar] = useState<File | null>(null)
  const [avatarPreview, setAvatarPreview] = useState<string>('')
  const [error, setError] = useState('')
  const [dateError, setDateError] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [confirmPasswordError, setConfirmPasswordError] = useState('')
  const [nicknameError, setNicknameError] = useState('')
  const [emailError, setEmailError] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isVisible, setIsVisible] = useState(false)
  const [currentStep, setCurrentStep] = useState(0)
  const [isCheckingNickname, setIsCheckingNickname] = useState(false)
  const [isCheckingEmail, setIsCheckingEmail] = useState(false)
  
  // Function to check if all required fields are filled
  const areRequiredFieldsFilled = () => {
    return (
      formData.dateOfBirth !== '' &&
      formData.gender !== '' &&
      formData.firstname !== '' &&
      formData.lastname !== '' &&
      formData.email !== '' && 
      formData.email.includes('@') && 
      formData.email.includes('.') &&
      formData.password !== '' && 
      formData.password.length >= 8 &&
      formData.password === formData.confirmPassword &&
      !emailError && 
      !passwordError && 
      !confirmPasswordError && 
      !dateError
    )
  }
  
  const totalSteps = 11 // Total number of form fields
  
  const goToNextStep = () => {
    if (currentStep < totalSteps - 1) {
      setCurrentStep(currentStep + 1)
    }
  }
  
  const goToPreviousStep = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1)
    }
  }
  
  const skipStep = () => {
    // Only allow skipping optional fields
    // For step 0 (nickname), it's optional so we can skip
    // For other required fields, we shouldn't allow skipping
    if (currentStep === 0) {
      goToNextStep()
    }
  }

  const toggleVisibility = () => setIsVisible(!isVisible)

  // Debounce function to limit API calls
  const debounce = (func: Function, delay: number) => {
    let timeoutId: NodeJS.Timeout
    return (...args: any[]) => {
      clearTimeout(timeoutId)
      timeoutId = setTimeout(() => func(...args), delay)
    }
  }

  // Check if nickname is unique - using real API call
  const checkNicknameUnique = async (nickname: string) => {
    if (!nickname || nickname.trim() === '') {
      setNicknameError('')
      return
    }

    try {
      setIsCheckingNickname(true)
      const response = await fetch(`http://localhost:8080/api/check-nickname?nickname=${encodeURIComponent(nickname)}`)
      const data = await response.json()
      
      if (data.success && data.exists) {
        setNicknameError('This nickname is already taken')
      } else {
        setNicknameError('')
      }
    } catch (err) {
      console.error('Error checking nickname:', err)
    } finally {
      setIsCheckingNickname(false)
    }
  }

  // Check if email is unique
  const checkEmailUnique = async (email: string) => {
    if (!email || email.trim() === '') {
      setEmailError('')
      return
    }

    try {
      setIsCheckingEmail(true)
      const response = await fetch(`http://localhost:8080/api/check-email?email=${encodeURIComponent(email)}`)
      const data = await response.json()
      
      if (data.success && data.exists) {
        setEmailError('This email is already registered')
      } else {
        setEmailError('')
      }
    } catch (err) {
      console.error('Error checking email:', err)
    } finally {
      setIsCheckingEmail(false)
    }
  }

  // Debounced versions of the check functions
  const debouncedCheckNickname = debounce(checkNicknameUnique, 500)
  const debouncedCheckEmail = debounce(checkEmailUnique, 500)

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target
    
    setFormData({
      ...formData,
      [name]: value,
    })
    
    // Password validation
    if (name === 'password') {
      if (value.length < 8 && value.length > 0) {
        setPasswordError('Password must be at least 8 characters')
      } else if (value.length > LIMITS.password) {
        setPasswordError(`Password cannot exceed ${LIMITS.password} characters`)
      } else {
        setPasswordError('')
      }
      
      // Check if passwords match when password changes
      if (formData.confirmPassword && value !== formData.confirmPassword) {
        setConfirmPasswordError('Passwords do not match')
      } else if (formData.confirmPassword) {
        setConfirmPasswordError('')
      }
    }
    
    // Confirm password validation
    if (name === 'confirmPassword') {
      if (value !== formData.password) {
        setConfirmPasswordError('Passwords do not match')
      } else {
        setConfirmPasswordError('')
      }
    }
    
    // Check nickname uniqueness and length
    if (name === 'nickname') {
      if (value.length > LIMITS.nickname) {
        setNicknameError(`Nickname cannot exceed ${LIMITS.nickname} characters`)
      } else if (value.trim() !== '') {
        // Check against database immediately
        checkNicknameUnique(value)
      } else {
        setNicknameError('')
      }
    }
    
    // Check email uniqueness, length, and format
    if (name === 'email') {
      if (value.length > LIMITS.email) {
        setEmailError(`Email cannot exceed ${LIMITS.email} characters`)
      } else if ((!value.includes('@') || !value.includes('.')) && value.trim() !== '') {
        setEmailError('Email must contain @ and . symbols')
      } else if (value.trim() !== '') {
        debouncedCheckEmail(value)
      }
    }
  }

  const handleSelectChange = (value: string, name: keyof typeof formData) => {
    setFormData({
      ...formData,
      [name]: value,
    })
  }

  const handleDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedDate = new Date(e.target.value)
    const age = calculateAge(e.target.value)
    
    if (age < 16) {
      setDateError('You must be older than 16 years old to register')
    } else if (age > 130) {
      setDateError('Please enter a valid date of birth')
    } else {
      setDateError('')
    }
    
    setFormData({
      ...formData,
      dateOfBirth: e.target.value
    })
  }

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        setError('Avatar file size must be less than 5MB')
        return
      }
      if (!file.type.startsWith('image/')) {
        setError('Please upload an image file')
        return
      }
      setAvatar(file)
      const reader = new FileReader()
      reader.onloadend = () => {
        setAvatarPreview(reader.result as string)
      }
      reader.readAsDataURL(file)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setError('')
    
    // Validate password length
    if (formData.password.length < 8) {
      setError('Password must be at least 8 characters')
      setIsLoading(false)
      return
    }
    
    // Validate maximum lengths
    if (formData.password.length > LIMITS.password) {
      setError(`Password cannot exceed ${LIMITS.password} characters`)
      setIsLoading(false)
      return
    }
    
    if (formData.nickname && formData.nickname.length > LIMITS.nickname) {
      setError(`Nickname cannot exceed ${LIMITS.nickname} characters`)
      setIsLoading(false)
      return
    }
    
    if (formData.email.length > LIMITS.email) {
      setError(`Email cannot exceed ${LIMITS.email} characters`)
      setIsLoading(false)
      return
    }
    
    // Validate password match
    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match')
      setIsLoading(false)
      return
    }

    // Validate required fields
    if (!formData.dateOfBirth || !formData.gender || 
        !formData.firstname || !formData.lastname || !formData.email || !formData.password) {
      setError('Please fill in all required fields')
      setIsLoading(false)
      return
    }

    // Validate age
    const age = calculateAge(formData.dateOfBirth)
    if (age < 16) {
      setError('You must be older than 16 years old to register')
      setIsLoading(false)
      return
    }
    if (age > 130) {
      setError('Please enter a valid date of birth')
      setIsLoading(false)
      return
    }
    
    // Check for nickname and email validation errors
    if (nicknameError) {
      setError(nicknameError)
      setIsLoading(false)
      return
    }
    
    if (emailError) {
      setError(emailError)
      setIsLoading(false)
      return
    }
    
    // If nickname is provided, check uniqueness one more time before submission
    if (formData.nickname.trim() !== '') {
      try {
        const response = await fetch(`http://localhost:8080/api/check-nickname?nickname=${encodeURIComponent(formData.nickname)}`)
        const data = await response.json()
        
        if (data.success && data.exists) {
          setError('This nickname is already taken. Please choose a different one.')
          setIsLoading(false)
          return
        }
      } catch (err) {
        console.error('Error checking nickname:', err)
      }
    }
    
    // Check email uniqueness one more time before submission
    try {
      const response = await fetch(`http://localhost:8080/api/check-email?email=${encodeURIComponent(formData.email)}`)
      const data = await response.json()
      
      if (data.success && data.exists) {
        setError('This email is already registered. Please use a different email address.')
        setIsLoading(false)
        return
      }
    } catch (err) {
      console.error('Error checking email:', err)
    }

    // If nickname is empty, use email username as nickname
    const dataToSend = { ...formData }
    if (!dataToSend.nickname.trim()) {
      dataToSend.nickname = formData.email.split('@')[0]
    }

    try {
      const formDataToSend = new FormData()
      Object.entries(dataToSend).forEach(([key, value]) => {
        if (key !== 'confirmPassword') {
          formDataToSend.append(
            key === 'dateOfBirth' ? 'date_of_birth' : 
            key === 'aboutMe' ? 'about_me' : 
            key === 'profileVisibility' ? 'profile_visibility' : 
            key, 
            value
          )
        }
      })

      if (avatar) {
        formDataToSend.append('avatar', avatar)
      }

      const response = await fetch('http://localhost:8080/api/register', {
        method: 'POST',
        body: formDataToSend,
      })

      const data = await response.json()
      
      if (data.success) {
        router.push('/login')
      } else {
        // Handle specific error messages for email and nickname uniqueness
        if (data.error && data.error.includes('email already exists')) {
          setError('This email is already registered. Please use a different email address.')
        } else if (data.error && data.error.includes('username already exists')) {
          setError('This nickname is already taken. Please choose a different nickname.')
        } else {
          setError(data.error || 'Registration failed')
        }
      }
    } catch (err) {
      console.error('Registration error:', err)
      setError('An error occurred during registration')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-gray-50 to-gray-100 dark:from-gray-900 dark:to-gray-800 px-4 py-8 sm:py-12 md:py-16">
      <div className="w-full max-w-6xl mx-auto">
        {/* Logo and branding */}
        <div className="text-center mb-6 sm:mb-8">
          <div className="inline-flex items-center justify-center w-12 h-12 sm:w-16 sm:h-16 rounded-full bg-gray-800 dark:bg-gray-700 mb-4 sm:mb-5 shadow-lg ring-4 ring-gray-100 dark:ring-gray-600/30">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 sm:h-8 sm:w-8 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
            </svg>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight">Social Network</h1>
          <p className="text-sm sm:text-base text-muted-foreground mt-2">Connect with friends and the world around you</p>
        </div>
        
        <Card className="border-0 shadow-xl overflow-hidden bg-white dark:bg-gray-900 w-full max-w-4xl mx-auto">
          <div className="h-1 bg-gray-800 dark:bg-gray-700"></div>
          <CardHeader className="space-y-1 pb-3 pt-4 sm:pb-4 sm:pt-6">
            <CardTitle className="text-lg sm:text-xl font-bold text-foreground">
              Create an Account
            </CardTitle>
            <CardDescription className="text-sm text-muted-foreground">
              Join our community today
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6 sm:space-y-8 px-4 sm:px-8 md:px-12 lg:px-16">
            <form onSubmit={handleSubmit} className="space-y-6 sm:space-y-8 w-full">
            {/* Step-by-step form */}
            <div className="w-full">
              {/* Step indicator */}
              <div className="mb-4 sm:mb-6">
                <div className="flex justify-between items-center">
                  <span className="text-xs sm:text-sm font-medium">Step {currentStep + 1} of {totalSteps}</span>
                  <span className="text-xs sm:text-sm text-gray-500">{Math.round(((currentStep + 1) / totalSteps) * 100)}% completed</span>
                </div>
                <div className="w-full bg-gray-200 dark:bg-gray-700 h-1.5 sm:h-2 mt-1.5 sm:mt-2 rounded-full overflow-hidden">
                  <div 
                    className="bg-gray-800 dark:bg-gray-500 h-full rounded-full transition-all duration-300 ease-in-out" 
                    style={{ width: `${((currentStep + 1) / totalSteps) * 100}%` }}
                  ></div>
                </div>
              </div>
              
              {/* Form steps */}
              {currentStep === 0 && (
                <div>
                  <div className="space-y-1 sm:space-y-2 w-full">
                    <Label htmlFor="nickname" className="text-xs sm:text-sm font-medium flex items-center space-x-1.5">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3 sm:h-4 sm:w-4 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                      </svg>
                      <span>Nickname (optional)</span>
                    </Label>
                    <div className="relative mt-1 sm:mt-1.5 w-full">
                      <div className="relative">
                        <Input
                          id="nickname"
                          name="nickname"
                          placeholder="Choose a unique nickname"
                          value={formData.nickname}
                          onChange={handleChange}
                          className={`h-10 sm:h-12 md:h-14 px-3 sm:px-4 md:px-6 bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700 focus-visible:ring-gray-500 w-full text-sm sm:text-base min-w-full ${nicknameError ? 'border-red-500' : ''}`}
                        />
                        {isCheckingNickname && (
                          <div className="absolute right-3 top-1/2 transform -translate-y-1/2">
                            <svg className="animate-spin h-5 w-5 text-gray-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                          </div>
                        )}
                      </div>
                      {nicknameError && (
                        <div className="flex items-center space-x-2 mt-1 bg-red-50 dark:bg-red-900/20 p-2 rounded-md border border-red-200 dark:border-red-800">
                          <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-red-500" viewBox="0 0 20 20" fill="currentColor">
                            <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                          </svg>
                          <p className="text-xs sm:text-sm text-red-500">{nicknameError}</p>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex justify-between mt-4 sm:mt-6">
                    <Button 
                      type="button" 
                      variant="outline" 
                      onClick={skipStep} 
                      className="w-[48%] sm:w-1/3 h-9 sm:h-10 text-xs sm:text-sm"
                    >
                      Skip
                    </Button>
                    <Button 
                      type="button" 
                      onClick={goToNextStep} 
                      disabled={nicknameError !== ''}
                      className="w-[48%] sm:w-1/3 h-9 sm:h-10 text-xs sm:text-sm bg-gray-800 hover:bg-gray-900 text-white disabled:opacity-50"
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
              
              {currentStep === 1 && (
                <div>
                  <div className="space-y-1 sm:space-y-2 w-full">
                <Label htmlFor="dateOfBirth" className="text-xs sm:text-sm font-medium flex items-center space-x-1.5">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3 sm:h-4 sm:w-4 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                  <span>Date of Birth <span className="text-red-500">*</span></span>
                </Label>
                <div className="relative mt-1 sm:mt-1.5 w-full">
                  <Input
                    id="dateOfBirth"
                    name="dateOfBirth"
                    type="date"
                    value={formData.dateOfBirth}
                    onChange={handleDateChange}
                    required
                    max={MAX_DATE.toISOString().split('T')[0]}
                    min={MIN_DATE.toISOString().split('T')[0]}
                    className="h-10 sm:h-12 md:h-14 px-3 sm:px-4 md:px-6 bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700 focus-visible:ring-gray-500 w-full text-sm sm:text-base min-w-full"
                  />
                </div>
                {dateError && (
                  <p className="text-xs sm:text-sm text-red-500 mt-1">{dateError}</p>
                )}
                  </div>
                  <div className="flex justify-between mt-4 sm:mt-6">
                    <Button 
                      type="button" 
                      variant="outline" 
                      onClick={goToPreviousStep} 
                      className="w-[30%] sm:w-1/3 h-9 sm:h-10 text-xs sm:text-sm"
                    >
                      Back
                    </Button>
                    <Button 
                      type="button" 
                      onClick={goToNextStep} 
                      disabled={dateError !== '' || formData.dateOfBirth === ''}
                      className="w-[65%] sm:w-2/3 h-9 sm:h-10 text-xs sm:text-sm bg-gray-800 hover:bg-gray-900 text-white disabled:opacity-50"
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
              
              {currentStep === 2 && (
                <div>
                  <div className="space-y-1 sm:space-y-2 w-full">
                <Label htmlFor="gender" className="text-xs sm:text-sm font-medium flex items-center space-x-1.5">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3 sm:h-4 sm:w-4 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                  </svg>
                  <span>Gender <span className="text-red-500">*</span></span>
                </Label>
                <Select 
                  value={formData.gender} 
                  onValueChange={(value: string) => handleSelectChange(value, 'gender')}
                >
                  <SelectTrigger id="gender" className="h-10 sm:h-12 md:h-14 px-3 sm:px-4 md:px-6 bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700 focus-visible:ring-gray-500 w-full text-sm sm:text-base min-w-full">
                    <SelectValue placeholder="Select gender" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="male" className="text-sm sm:text-base">Male</SelectItem>
                    <SelectItem value="female" className="text-sm sm:text-base">Female</SelectItem>
                    <SelectItem value="other" className="text-sm sm:text-base">Other</SelectItem>
                    <SelectItem value="prefer-not-to-say" className="text-sm sm:text-base">Prefer not to say</SelectItem>
                  </SelectContent>
                </Select>
                  </div>
                  <div className="flex justify-between mt-4 sm:mt-6">
                    <Button 
                      type="button" 
                      variant="outline" 
                      onClick={goToPreviousStep} 
                      className="w-[48%] sm:w-1/3 h-9 sm:h-10 text-xs sm:text-sm"
                    >
                      Back
                    </Button>
                    <Button 
                      type="button" 
                      onClick={goToNextStep} 
                      disabled={formData.gender === ''}
                      className="w-[48%] sm:w-1/3 h-9 sm:h-10 text-xs sm:text-sm bg-gray-800 hover:bg-gray-900 text-white disabled:opacity-50"
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
              
              {currentStep === 3 && (
                <div>
                  <div className="space-y-2 w-full">
                    <Label htmlFor="firstname" className="text-sm font-medium flex items-center space-x-1.5">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                      </svg>
                      <span>First Name <span className="text-red-500">*</span></span>
                    </Label>
                    <div className="relative mt-1.5 w-full">
                      <Input
                        id="firstname"
                        name="firstname"
                        placeholder="Enter your first name"
                        value={formData.firstname}
                        onChange={handleChange}
                        required
                        className="h-14 px-6 bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700 focus-visible:ring-gray-500 w-full text-base min-w-full"
                      />
                    </div>
                  </div>
                  <div className="flex justify-between mt-6">
                    <Button 
                      type="button" 
                      variant="outline" 
                      onClick={goToPreviousStep} 
                      className="w-1/3"
                    >
                      Back
                    </Button>
                    <Button 
                      type="button" 
                      onClick={goToNextStep} 
                      disabled={formData.firstname === ''}
                      className="w-1/3 bg-gray-800 hover:bg-gray-900 text-white disabled:opacity-50"
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
              
              {currentStep === 4 && (
                <div>
                  <div className="space-y-2 w-full">
                    <Label htmlFor="lastname" className="text-sm font-medium flex items-center space-x-1.5">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                      </svg>
                      <span>Last Name <span className="text-red-500">*</span></span>
                    </Label>
                    <div className="relative mt-1.5 w-full">
                      <Input
                        id="lastname"
                        name="lastname"
                        placeholder="Enter your last name"
                        value={formData.lastname}
                        onChange={handleChange}
                        required
                        className="h-14 px-6 bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700 focus-visible:ring-gray-500 w-full text-base min-w-full"
                      />
                    </div>
                  </div>
                  <div className="flex justify-between mt-6">
                    <Button 
                      type="button" 
                      variant="outline" 
                      onClick={goToPreviousStep} 
                      className="w-1/3"
                    >
                      Back
                    </Button>
                    <Button 
                      type="button" 
                      onClick={goToNextStep} 
                      disabled={formData.lastname === ''}
                      className="w-1/3 bg-gray-800 hover:bg-gray-900 text-white disabled:opacity-50"
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
              
              {currentStep === 5 && (
                <div>
                  <div className="space-y-2 w-full">
                    <Label htmlFor="email" className="text-sm font-medium flex items-center space-x-1.5">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                      </svg>
                      <span>Email <span className="text-red-500">*</span></span>
                    </Label>
                    <div className="relative mt-1.5 w-full">
                      <div className="relative">
                        <Input
                          id="email"
                          name="email"
                          type="email"
                          placeholder="Enter your email"
                          value={formData.email}
                          onChange={handleChange}
                          required
                          className={`h-14 px-6 bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700 focus-visible:ring-gray-500 w-full text-base min-w-full ${emailError ? 'border-red-500' : ''}`}
                        />
                        {isCheckingEmail && (
                          <div className="absolute right-3 top-1/2 transform -translate-y-1/2">
                            <svg className="animate-spin h-5 w-5 text-gray-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                          </div>
                        )}
                      </div>
                      {emailError && (
                        <p className="text-xs sm:text-sm text-red-500 mt-1">{emailError}</p>
                      )}
                      {(!formData.email.includes('@') || !formData.email.includes('.')) && formData.email.trim() !== '' && !emailError && (
                        <p className="text-xs sm:text-sm text-red-500 mt-1">Email must contain @ and . symbols</p>
                      )}
                    </div>
                  </div>
                  <div className="flex justify-between mt-6">
                    <Button 
                      type="button" 
                      variant="outline" 
                      onClick={goToPreviousStep} 
                      className="w-1/3"
                    >
                      Back
                    </Button>
                    <Button 
                      type="button" 
                      onClick={goToNextStep} 
                      disabled={!formData.email.includes('@') || !formData.email.includes('.') || emailError !== ''}
                      className="w-1/3 bg-gray-800 hover:bg-gray-900 text-white disabled:opacity-50"
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
              
              {currentStep === 6 && (
                <div>
                  <div className="space-y-2 w-full">
                    <Label htmlFor="password" className="text-sm font-medium flex items-center space-x-1.5">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                      </svg>
                      <span>Password <span className="text-red-500">*</span></span>
                    </Label>
                    <div className="relative mt-1.5 w-full">
                      <Input
                        id="password"
                        name="password"
                        type={isVisible ? "text" : "password"}
                        placeholder="Choose a password"
                        value={formData.password}
                        onChange={handleChange}
                        required
                        className="h-14 px-6 bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700 focus-visible:ring-gray-500 w-full text-base min-w-full pr-10"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={toggleVisibility}
                        className="absolute right-1 top-1/2 transform -translate-y-1/2 h-8 w-8 text-muted-foreground hover:text-foreground"
                      >
                        {isVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </Button>
                    </div>
                    {passwordError && (
                      <p className="text-xs sm:text-sm text-red-600 mt-1">{passwordError}</p>
                    )}
                  </div>
                  <div className="flex justify-between mt-6">
                    <Button 
                      type="button" 
                      variant="outline" 
                      onClick={goToPreviousStep} 
                      className="w-1/3"
                    >
                      Back
                    </Button>
                    <Button 
                      type="button" 
                      onClick={goToNextStep} 
                      disabled={formData.password.length < 8 || passwordError !== ''}
                      className="w-1/3 bg-gray-800 hover:bg-gray-900 text-white disabled:opacity-50"
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
              
              {currentStep === 7 && (
                <div>
                  <div className="space-y-2 w-full">
                    <Label htmlFor="confirmPassword" className="text-sm font-medium flex items-center space-x-1.5">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                      </svg>
                      <span>Confirm Password <span className="text-red-500">*</span></span>
                    </Label>
                    <div className="relative mt-1.5 w-full">
                      <Input
                        id="confirmPassword"
                        name="confirmPassword"
                        type="password"
                        placeholder="Confirm your password"
                        value={formData.confirmPassword}
                        onChange={handleChange}
                        required
                        className={`h-14 px-6 bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700 focus-visible:ring-gray-500 w-full text-base min-w-full ${confirmPasswordError ? 'border-red-500' : ''}`}
                      />
                    </div>
                    {confirmPasswordError && (
                      <p className="text-xs sm:text-sm text-red-500 mt-1">{confirmPasswordError}</p>
                    )}
                  </div>
                  <div className="flex justify-between mt-6">
                    <Button 
                      type="button" 
                      variant="outline" 
                      onClick={goToPreviousStep} 
                      className="w-1/3"
                    >
                      Back
                    </Button>
                    <Button 
                      type="button" 
                      onClick={goToNextStep}
                      disabled={formData.password !== formData.confirmPassword || formData.confirmPassword === ''}
                      className="w-1/3 bg-gray-800 hover:bg-gray-900 text-white disabled:opacity-50"
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </div>
            
            {currentStep === 8 && (
              <div>
                <div className="space-y-2 w-full">
                  <Label htmlFor="avatar" className="text-sm font-medium flex items-center space-x-1.5">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                    <span>Avatar <span className="text-gray-500 font-normal">(optional)</span></span>
                  </Label>
                  <div className="flex items-center gap-4">
                    <Input
                      id="avatar"
                      type="file"
                      name="avatar"
                      accept="image/*"
                      onChange={handleAvatarChange}
                      className="h-14 px-6 bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700 focus-visible:ring-gray-500 w-full text-base min-w-full"
                    />
                    {avatarPreview && (
                      <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-gray-200 dark:border-gray-700 flex-shrink-0">
                        <img src={avatarPreview} alt="Avatar preview" className="w-full h-full object-cover" />
                      </div>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">Maximum file size: 5MB</p>
                </div>
                <div className="flex justify-between mt-6">
                  <Button 
                    type="button" 
                    variant="outline" 
                    onClick={goToPreviousStep} 
                    className="w-1/3"
                  >
                    Back
                  </Button>
                  <Button 
                    type="button" 
                    onClick={goToNextStep}
                    className="w-1/3 bg-gray-800 hover:bg-gray-900 text-white"
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
            
            {currentStep === 9 && (
              <div>
                <div className="space-y-2 w-full">
                  <Label htmlFor="profileVisibility" className="text-sm font-medium flex items-center space-x-1.5">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    </svg>
                    <span>Profile Visibility <span className="text-gray-500 font-normal">(optional)</span></span>
                  </Label>
                  <Select 
                    value={formData.profileVisibility}
                    onValueChange={(value: string) => handleSelectChange(value, 'profileVisibility')}
                  >
                    <SelectTrigger id="profileVisibility" className="h-14 px-6 bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700 focus-visible:ring-gray-500 w-full text-base min-w-full">
                      <SelectValue placeholder="Select visibility" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="public">Public</SelectItem>
                      <SelectItem value="private">Private</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex justify-between mt-6">
                  <Button 
                    type="button" 
                    variant="outline" 
                    onClick={goToPreviousStep} 
                    className="w-1/3"
                  >
                    Back
                  </Button>
                  <Button 
                    type="button" 
                    onClick={goToNextStep}
                    className="w-1/3 bg-gray-800 hover:bg-gray-900 text-white"
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
            
            {currentStep === 10 && (
              <div>
                <div className="space-y-2 w-full">
                  <Label htmlFor="aboutMe" className="text-sm font-medium flex items-center space-x-1.5">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                    </svg>
                    <span>About Me <span className="text-gray-500 font-normal">(optional)</span></span>
                  </Label>
                  <div className="relative mt-1.5">
                    <textarea
                      id="aboutMe"
                      name="aboutMe"
                      placeholder="Tell us about yourself"
                      value={formData.aboutMe}
                      onChange={(e) => setFormData({...formData, aboutMe: e.target.value})}
                      className="w-full h-28 px-6 py-4 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-md focus:outline-none focus:ring-2 focus:ring-gray-500 resize-none text-base min-w-full"
                    />
                  </div>
                </div>
                <div className="flex justify-between mt-6">
                  <Button 
                    type="button" 
                    variant="outline" 
                    onClick={goToPreviousStep} 
                    className="w-1/3"
                  >
                    Back
                  </Button>
                  <Button 
                    type="submit" 
                    disabled={!areRequiredFieldsFilled()}
                    className="w-1/3 bg-gray-800 hover:bg-gray-900 text-white disabled:opacity-50"
                  >
                    Register
                  </Button>
                </div>
              </div>
            )}
            
            {error && (
              <div className="text-sm text-red-600 bg-red-50 dark:bg-red-900/20 p-3 rounded-md border border-red-200 dark:border-red-800 flex items-start">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-red-500 mr-2 mt-0.5 flex-shrink-0" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                </svg>
                <span>{error}</span>
              </div>
            )}
            
            <Button
              type="submit"
              disabled={isLoading || !areRequiredFieldsFilled()}
              className="w-full h-14 bg-gray-800 hover:bg-gray-900 dark:bg-gray-700 dark:hover:bg-gray-600 text-white font-medium shadow-md hover:shadow-lg transition-all duration-200 text-lg md:max-w-full disabled:opacity-50"
            >
              {isLoading ? (
                <div className="flex items-center justify-center">
                  <svg className="animate-spin -ml-1 mr-3 h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  Creating Account...
                </div>
              ) : "Create Account"}
            </Button>
          </form>
        </CardContent>
        <CardFooter className="flex justify-center text-sm text-muted-foreground py-6 border-t">
          <p>
            Already have an account?{' '}
            <a href="/login" className="text-gray-700 dark:text-gray-300 font-medium hover:underline">
              Sign in
            </a>
          </p>
        </CardFooter>
      </Card>
      
      <div className="text-center mt-8 text-xs text-muted-foreground/80">
        <p> 2025 Social Network. All rights reserved.</p>
      </div>
    </div>
  </div>
  )
}
