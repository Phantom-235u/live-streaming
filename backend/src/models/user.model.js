const mongoose = require('mongoose')
const bcrypt = require('bcryptjs')

const userSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true
    },
    username: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true
    },
    password: {
        type: String,
        required: true
    },
    dob: {
        type: Date
    },
    gender: {
        type: String,
        enum: ['male', 'female', 'others']
    },
    bio: {
        type: String,
        default: '',
        maxLength: 200,
        trim: true
    },
    bannerTheme: {
        type: String,
        default: 'purple-nebula'
    },
    socialLinks: {
        twitter: { type: String, default: '', trim: true },
        discord: { type: String, default: '', trim: true },
        youtube: { type: String, default: '', trim: true },
        instagram: { type: String, default: '', trim: true }
    },
    streamKey: {
        type: String,
        unique: true,
        default: require('uuid').v4
    },
    livewatches: {
        type: Number,
        default: 0
    },
    videos: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Video' }],
    following: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    followers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
}, { timestamps: true })



// ✅ Mongoose 9 — async hook mein next() nahi chahiye, promise return karo
userSchema.pre('save', async function () {
    if (this.isModified('password')) {
        this.password = await bcrypt.hash(this.password, 10)
    }
})

userSchema.methods.comparePassword = async function (enteredPassword) {
    return await bcrypt.compare(enteredPassword, this.password)
}


module.exports = mongoose.model('User', userSchema)