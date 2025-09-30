// Database Manager using IndexedDB
class DatabaseManager {
    constructor() {
        this.dbName = 'SportsSchedulerDB';
        this.dbVersion = 1;
        this.db = null;
    }

    async init() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(this.dbName, this.dbVersion);
            
            request.onerror = () => reject(request.error);
            request.onsuccess = () => {
                this.db = request.result;
                resolve();
            };
            
            request.onupgradeneeded = (event) => {
                const db = event.target.result;
                
                // Create object stores
                if (!db.objectStoreNames.contains('schedules')) {
                    const scheduleStore = db.createObjectStore('schedules', { keyPath: 'weekKey' });
                    scheduleStore.createIndex('date', 'date', { unique: false });
                }
                
                if (!db.objectStoreNames.contains('completions')) {
                    const completionStore = db.createObjectStore('completions', { keyPath: 'dateKey' });
                    completionStore.createIndex('weekKey', 'weekKey', { unique: false });
                }
                
                if (!db.objectStoreNames.contains('attendance')) {
                    const attendanceStore = db.createObjectStore('attendance', { keyPath: 'dateKey' });
                    attendanceStore.createIndex('weekKey', 'weekKey', { unique: false });
                }
            };
        });
    }

    async saveSchedule(weekKey, schedule) {
        const transaction = this.db.transaction(['schedules'], 'readwrite');
        const store = transaction.objectStore('schedules');
        
        return new Promise((resolve, reject) => {
            const request = store.put({
                weekKey: weekKey,
                schedule: schedule,
                lastUpdated: new Date().toISOString()
            });
            
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    }

    async getSchedule(weekKey) {
        const transaction = this.db.transaction(['schedules'], 'readonly');
        const store = transaction.objectStore('schedules');
        
        return new Promise((resolve, reject) => {
            const request = store.get(weekKey);
            
            request.onsuccess = () => {
                resolve(request.result ? request.result.schedule : null);
            };
            request.onerror = () => reject(request.error);
        });
    }

    async saveCompletion(dateKey, weekKey, completed) {
        const transaction = this.db.transaction(['completions'], 'readwrite');
        const store = transaction.objectStore('completions');
        
        return new Promise((resolve, reject) => {
            const request = store.put({
                dateKey: dateKey,
                weekKey: weekKey,
                completed: completed,
                lastUpdated: new Date().toISOString()
            });
            
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    }

    async getCompletions(weekKey) {
        const transaction = this.db.transaction(['completions'], 'readonly');
        const store = transaction.objectStore('completions');
        const index = store.index('weekKey');
        
        return new Promise((resolve, reject) => {
            const request = index.getAll(weekKey);
            
            request.onsuccess = () => {
                const completions = {};
                request.result.forEach(item => {
                    completions[item.dateKey] = item.completed;
                });
                resolve(completions);
            };
            request.onerror = () => reject(request.error);
        });
    }

    async clearAllData() {
        const transaction = this.db.transaction(['schedules', 'completions'], 'readwrite');
        
        return Promise.all([
            new Promise((resolve, reject) => {
                const request = transaction.objectStore('schedules').clear();
                request.onsuccess = () => resolve();
                request.onerror = () => reject(request.error);
            }),
            new Promise((resolve, reject) => {
                const request = transaction.objectStore('completions').clear();
                request.onsuccess = () => resolve();
                request.onerror = () => reject(request.error);
            })
        ]);
    }

    // Backup and restore functionality
    async exportData() {
        const transaction = this.db.transaction(['schedules', 'completions'], 'readonly');
        
        const schedules = await new Promise((resolve, reject) => {
            const request = transaction.objectStore('schedules').getAll();
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
        
        const completions = await new Promise((resolve, reject) => {
            const request = transaction.objectStore('completions').getAll();
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
        
        return {
            schedules: schedules,
            completions: completions,
            exportDate: new Date().toISOString()
        };
    }

    async importData(data) {
        try {
            // Clear existing data first
            await this.clearAllData();
            
            // Import schedules
            if (data.schedules && data.schedules.length > 0) {
                const scheduleTransaction = this.db.transaction(['schedules'], 'readwrite');
                const scheduleStore = scheduleTransaction.objectStore('schedules');
                
                for (const schedule of data.schedules) {
                    await new Promise((resolve, reject) => {
                        const request = scheduleStore.put(schedule);
                        request.onsuccess = () => resolve();
                        request.onerror = () => reject(request.error);
                    });
                }
            }
            
            // Import completions
            if (data.completions && data.completions.length > 0) {
                const completionTransaction = this.db.transaction(['completions'], 'readwrite');
                const completionStore = completionTransaction.objectStore('completions');
                
                for (const completion of data.completions) {
                    await new Promise((resolve, reject) => {
                        const request = completionStore.put(completion);
                        request.onsuccess = () => resolve();
                        request.onerror = () => reject(request.error);
                    });
                }
            }
            
            // Import attendance records if they exist
            if (data.attendanceRecords) {
                const attendanceTransaction = this.db.transaction(['attendance'], 'readwrite');
                const attendanceStore = attendanceTransaction.objectStore('attendance');
                
                for (const [dateKey, record] of Object.entries(data.attendanceRecords)) {
                    await new Promise((resolve, reject) => {
                        const request = attendanceStore.put({
                            dateKey: dateKey,
                            weekKey: record.weekKey || 'unknown',
                            record: record,
                            lastUpdated: new Date().toISOString()
                        });
                        request.onsuccess = () => resolve();
                        request.onerror = () => reject(request.error);
                    });
                }
            }
            
            console.log('Import completed successfully');
        } catch (error) {
            console.error('Import failed:', error);
            throw error;
        }
    }
}

// Optional Cloud Database Manager using Firebase Firestore
class CloudDatabaseManager {
    constructor(firebaseConfig) {
        this.firebaseConfig = firebaseConfig;
        this.app = null;
        this.db = null;
        this.enabled = !!firebaseConfig && typeof firebase !== 'undefined';
    }

    async init() {
        if (!this.enabled) return;
        this.app = firebase.initializeApp(this.firebaseConfig);
        this.db = firebase.firestore();
    }

    // Firestore collections: schedules (doc: weekKey), attendance (doc: dateKey), meta/completions optional
    async saveSchedule(weekKey, schedule) {
        if (!this.enabled) return;
        await this.db.collection('schedules').doc(weekKey).set({
            weekKey,
            schedule,
            lastUpdated: new Date().toISOString()
        });
    }

    async getSchedule(weekKey) {
        if (!this.enabled) return null;
        const snap = await this.db.collection('schedules').doc(weekKey).get();
        return snap.exists ? snap.data().schedule : null;
    }

    async saveCompletion(dateKey, weekKey, completed) {
        if (!this.enabled) return;
        await this.db.collection('completions').doc(dateKey).set({
            dateKey, weekKey, completed, lastUpdated: new Date().toISOString()
        });
    }

    async getCompletions(weekKey) {
        if (!this.enabled) return {};
        const qs = await this.db.collection('completions').where('weekKey', '==', weekKey).get();
        const result = {};
        qs.forEach(doc => { result[doc.data().dateKey] = doc.data().completed; });
        return result;
    }

    async clearAllData() {
        if (!this.enabled) return;
        const batch = this.db.batch();
        const sched = await this.db.collection('schedules').get();
        sched.forEach(doc => batch.delete(doc.ref));
        const comp = await this.db.collection('completions').get();
        comp.forEach(doc => batch.delete(doc.ref));
        const att = await this.db.collection('attendance').get();
        att.forEach(doc => batch.delete(doc.ref));
        await batch.commit();
    }

    async saveAttendance(dateKey, weekKey, record) {
        if (!this.enabled) return;
        await this.db.collection('attendance').doc(dateKey).set({
            dateKey, weekKey, ...record, lastUpdated: new Date().toISOString()
        });
    }

    async deleteAttendance(dateKey) {
        if (!this.enabled) return;
        await this.db.collection('attendance').doc(dateKey).delete();
    }

    async queryAttendance(filters) {
        if (!this.enabled) return [];
        let ref = this.db.collection('attendance');
        if (filters.person) ref = ref.where('attendees', 'array-contains', filters.person);
        if (filters.activity) ref = ref.where('activity', '==', filters.activity);
        // For date range, store dateKey as ISO (YYYY-MM-DD) and compare
        if (filters.dateFrom) ref = ref.where('date', '>=', filters.dateFrom);
        if (filters.dateTo) ref = ref.where('date', '<=', filters.dateTo);
        const qs = await ref.get();
        return qs.docs.map(d => d.data());
    }

    // Settings (global configuration like activities and random activities)
    async getSettings() {
        if (!this.enabled) return {};
        const snap = await this.db.collection('meta').doc('settings').get();
        return snap.exists ? snap.data() : {};
    }

    async saveSettings(settings) {
        if (!this.enabled) return;
        await this.db.collection('meta').doc('settings').set(settings, { merge: true });
    }
}

// Sports Scheduler Application
class SportsScheduler {
    constructor() {
        this.sports = ['Swim', 'Gym', 'Cycling'];
        this.randomSports = ['Running', 'Tennis', 'Basketball', 'Soccer', 'Yoga', 'Pilates', 'Boxing', 'Dancing'];
        this.customRandomActivities = null; // Will be loaded from storage; fallback to randomSports
        this.customActivities = ['Swim', 'Gym', 'Cycling']; // User-manageable activities
        this.teamMembers = ['Wei Jian', 'Li Chui', 'Wen Jun', 'Pei Yee', 'Yen Jun'];
        this.currentWeek = null;
        this.schedule = {};
        this.completionStatus = {};
        this.attendanceRecords = {};
        // Local IndexedDB removed; use only cloud (Firestore)
        this.db = null;
        this.cloudDb = new CloudDatabaseManager(window.FIREBASE_CONFIG || null);
        this.currentAttendanceDate = null;
        this.adminCredentials = { username: 'ADMIN', password: 'ADMIN' };
        
        this.initializeApp();
    }

    async initializeApp() {
        try {
            await this.cloudDb.init();
            // Load settings from Firestore (activities, random activities)
            await this.loadSettingsFromCloud();
            this.bindEvents();
            await this.loadData();
            await this.loadAttendanceRecords();
        } catch (error) {
            console.error('Failed to initialize cloud database:', error);
            alert('Cloud database is not available. Please check Firebase configuration.');
        }
    }

    // Simple test method to bypass database issues
    testGenerateSchedule() {
        console.log('Test: Generating schedule without database...');
        const today = new Date();
        const startOfWeek = this.getStartOfWeekUTC(today);
        
        this.currentWeek = this.formatWeekKey(startOfWeek);
        this.schedule = {};
        this.completionStatus = {};
        
        // Generate schedule for Monday-Friday
        const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
        const weekendDays = ['Saturday', 'Sunday'];
        
        // Generate schedule ensuring no consecutive rest days
        const schedule = this.generateNonConsecutiveSchedule(weekdays);
        
        // Assign activities to each day
        const sportDays = weekdays.filter(day => schedule[day] === 'sport');
        
        // Ensure all main sports appear in the week
        const mainSports = [...this.customActivities]; // Copy the array
        const shuffledMainSports = mainSports.sort(() => 0.5 - Math.random());
        
        // Assign first 3 sports days to the main sports
        for (let i = 0; i < Math.min(3, sportDays.length); i++) {
            const day = sportDays[i];
            const date = this.getDateForDay(startOfWeek, day);
            const dateKey = this.formatDateKey(date);
            
            this.schedule[dateKey] = {
                day: day,
                date: date,
                activity: shuffledMainSports[i],
                type: 'sport',
                completed: false
            };
        }
        
        // Assign 4th sport day to a weekly random activity (from managed list)
        if (sportDays.length >= 4) {
            const day = sportDays[3];
            const date = this.getDateForDay(startOfWeek, day);
            const dateKey = this.formatDateKey(date);
            const randomPool = this.getRandomActivitiesSource();
            const weeklyRandom = randomPool[Math.floor(Math.random() * randomPool.length)];
            
            this.schedule[dateKey] = {
                day: day,
                date: date,
                activity: weeklyRandom,
                type: 'sport',
                completed: false
            };
        }
        
        // Assign rest days
        weekdays.forEach(day => {
            if (schedule[day] === 'rest') {
                const date = this.getDateForDay(startOfWeek, day);
                const dateKey = this.formatDateKey(date);
                
                this.schedule[dateKey] = {
                    day: day,
                    date: date,
                    activity: 'Rest Day',
                    type: 'rest',
                    completed: false
                };
            }
        });
        
        // Assign rest days to weekends
        weekendDays.forEach(day => {
            const date = this.getDateForDay(startOfWeek, day);
            const dateKey = this.formatDateKey(date);
            
            this.schedule[dateKey] = {
                day: day,
                date: date,
                activity: 'Rest Day',
                type: 'rest',
                completed: false
            };
        });
        
        console.log('Test schedule generated:', this.schedule);
        this.displaySchedule();
        this.updateStats();
    }

    // All local fallbacks removed; cloud is the single source of truth

    bindEvents() {
        document.getElementById('generateWeek').addEventListener('click', async () => {
            const ok = await this.promptAdminAuth({
                titleHtml: '<i class="fas fa-shield-alt"></i> Admin Verification',
                message: 'Admin verification is required to generate a new weekly schedule. This will overwrite the current week if it exists.',
                confirmHtml: '<i class="fas fa-check"></i> Authorize & Generate'
            });
            if (!ok) return;
            await this.generateCurrentWeek();
        });

        document.getElementById('manageActivities').addEventListener('click', () => {
            this.showActivityModal();
        });

        document.getElementById('clearData').addEventListener('click', () => {
            this.showClearDataModal();
        });

        document.getElementById('exportJSON').addEventListener('click', async () => {
            await this.exportData('json');
        });

        document.getElementById('exportExcel').addEventListener('click', async () => {
            await this.exportData('excel');
        });

        document.getElementById('testGenerate').addEventListener('click', () => {
            this.showAttendanceReport();
        });

        // Activity Management Modal Events
        document.getElementById('closeActivity').addEventListener('click', () => {
            this.closeActivityModal();
        });

        document.getElementById('addActivity').addEventListener('click', () => {
            this.addNewActivity();
        });

        document.getElementById('addRandomActivity').addEventListener('click', () => {
            this.addNewRandomActivity();
        });

        // Clear Data modal button handlers are bound when the modal opens

        // Modal event handlers
        document.getElementById('cancelAttendance').addEventListener('click', () => {
            this.closeAttendanceModal();
        });

        document.getElementById('confirmAttendance').addEventListener('click', () => {
            this.confirmAttendance();
        });

        document.getElementById('closeReport').addEventListener('click', () => {
            this.closeReportModal();
        });

        // Filter event handlers
        document.getElementById('applyFilters').addEventListener('click', () => {
            this.applyFilters();
        });

        document.getElementById('clearFilters').addEventListener('click', () => {
            this.clearFilters();
        });

        // Close modals when clicking outside
        window.addEventListener('click', (event) => {
            const attendanceModal = document.getElementById('attendanceModal');
            const reportModal = document.getElementById('reportModal');
            
            if (event.target === attendanceModal) {
                this.closeAttendanceModal();
            }
            if (event.target === reportModal) {
                this.closeReportModal();
            }
        });

        // Close modals with X button
        document.querySelectorAll('.close').forEach(closeBtn => {
            closeBtn.addEventListener('click', (event) => {
                const modal = event.target.closest('.modal');
                if (modal) {
                    modal.style.display = 'none';
                }
            });
        });

        // Close modals when clicking outside
        window.addEventListener('click', (e) => {
            if (e.target.classList.contains('modal')) {
                e.target.style.display = 'none';
            }
        });
    }

    async generateCurrentWeek() {
        console.log('Generating new week schedule...');
        const today = new Date();
        const startOfWeek = this.getStartOfWeekUTC(today);
        
        this.currentWeek = this.formatWeekKey(startOfWeek);
        this.schedule = {};
        this.completionStatus = {};
        console.log('Current week key:', this.currentWeek);
        
        // Generate schedule for Monday-Friday
        const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
        const weekendDays = ['Saturday', 'Sunday'];
        
        // Generate schedule ensuring no consecutive rest days
        const schedule = this.generateNonConsecutiveSchedule(weekdays);
        
        // Assign activities to each day
        const sportDays = weekdays.filter(day => schedule[day] === 'sport');
        
        // Ensure all main sports appear in the week
        const mainSports = [...this.customActivities]; // Copy the array
        const shuffledMainSports = mainSports.sort(() => 0.5 - Math.random());
        
        // Assign first 3 sports days to the main sports
        for (let i = 0; i < Math.min(3, sportDays.length); i++) {
            const day = sportDays[i];
            const date = this.getDateForDay(startOfWeek, day);
            const dateKey = this.formatDateKey(date);
            
            this.schedule[dateKey] = {
                day: day,
                date: date,
                activity: shuffledMainSports[i],
                type: 'sport',
                completed: false
            };
        }
        
        // Assign 4th sport day to a random sport
        if (sportDays.length >= 4) {
            const day = sportDays[3];
            const date = this.getDateForDay(startOfWeek, day);
            const dateKey = this.formatDateKey(date);
            const randomSport = this.randomSports[Math.floor(Math.random() * this.randomSports.length)];
            
            this.schedule[dateKey] = {
                day: day,
                date: date,
                activity: randomSport,
                type: 'sport',
                completed: false
            };
        }
        
        // Assign rest days
        weekdays.forEach(day => {
            if (schedule[day] === 'rest') {
                const date = this.getDateForDay(startOfWeek, day);
                const dateKey = this.formatDateKey(date);
                
                this.schedule[dateKey] = {
                    day: day,
                    date: date,
                    activity: 'Rest Day',
                    type: 'rest',
                    completed: false
                };
            }
        });
        
        // Assign rest days to weekends
        weekendDays.forEach(day => {
            const date = this.getDateForDay(startOfWeek, day);
            const dateKey = this.formatDateKey(date);
            
            this.schedule[dateKey] = {
                day: day,
                date: date,
                activity: 'Rest Day',
                type: 'rest',
                completed: false
            };
        });
        
        await this.saveData();
        this.displaySchedule();
        this.updateStats();
    }

    getStartOfWeek(date) {
        const day = date.getDay();
        const diff = date.getDate() - day + (day === 0 ? -6 : 1); // Adjust when day is Sunday
        const startOfWeek = new Date(date);
        startOfWeek.setDate(diff);
        return startOfWeek;
    }

    // Normalize week key calculation to UTC Monday to avoid timezone discrepancies across devices
    getStartOfWeekUTC(date) {
        const day = date.getUTCDay(); // 0=Sun, 1=Mon, ...
        const diff = date.getUTCDate() - day + (day === 0 ? -6 : 1); // Monday-based
        // Construct a Date at 00:00:00 UTC on the calculated Monday
        const utcStart = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), diff));
        return utcStart;
    }

    getDateForDay(startOfWeek, dayName) {
        const dayIndex = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].indexOf(dayName);
        const date = new Date(startOfWeek);
        date.setDate(startOfWeek.getDate() + dayIndex);
        return date;
    }

    getRandomDays(days, count) {
        const shuffled = [...days].sort(() => 0.5 - Math.random());
        return shuffled.slice(0, count);
    }

    generateNonConsecutiveSchedule(weekdays) {
        // We need 4 sports days and 1 rest day (Tuesday, Wednesday, or Thursday)
        // Monday and Friday must always be sports
        const schedule = {};
        
        // Monday and Friday are always sports
        schedule['Monday'] = 'sport';
        schedule['Friday'] = 'sport';
        
        // Randomly select one day from Tuesday, Wednesday, Thursday for rest
        const middleDays = ['Tuesday', 'Wednesday', 'Thursday'];
        const restDay = middleDays[Math.floor(Math.random() * middleDays.length)];
        
        // Assign rest day
        schedule[restDay] = 'rest';
        
        // Assign sports to remaining days
        middleDays.forEach(day => {
            if (schedule[day] !== 'rest') {
                schedule[day] = 'sport';
            }
        });
        
        return schedule;
    }

    formatWeekKey(date) {
        // Always generate key as YYYY-MM-DD in UTC to ensure identical keys on all devices
        const utc = new Date(Date.UTC(date.getUTCFullYear ? date.getUTCFullYear() : date.getFullYear(),
                                      date.getUTCMonth ? date.getUTCMonth() : date.getMonth(),
                                      date.getUTCDate ? date.getUTCDate() : date.getDate()));
        return utc.toISOString().split('T')[0];
    }

    formatDateKey(date) {
        return date.toISOString().split('T')[0];
    }

    displaySchedule() {
        console.log('Displaying schedule...', this.schedule);
        const grid = document.getElementById('scheduleGrid');
        const weekTitle = document.getElementById('weekTitle');
        
        if (!this.schedule || Object.keys(this.schedule).length === 0) {
            console.log('No schedule data found');
            grid.innerHTML = '<div class="no-schedule">No schedule generated yet. Click "Generate This Week\'s Schedule" to start!</div>';
            weekTitle.textContent = 'No Schedule';
            return;
        }

        // Set week title
        const firstDay = Object.values(this.schedule)[0];
        const lastDay = Object.values(this.schedule)[6];
        weekTitle.textContent = `Week of ${this.formatDisplayDate(firstDay.date)} - ${this.formatDisplayDate(lastDay.date)}`;

        // Clear grid
        grid.innerHTML = '';

        // Sort schedule by date
        const sortedSchedule = Object.entries(this.schedule)
            .sort(([a], [b]) => new Date(a) - new Date(b));

        sortedSchedule.forEach(([dateKey, dayData]) => {
            const dayCard = this.createDayCard(dayData);
            grid.appendChild(dayCard);
        });
    }

    createDayCard(dayData) {
        const card = document.createElement('div');
        card.className = 'day-card';
        
        // Check if this is today
        const today = new Date();
        const cardDate = new Date(dayData.date);
        if (this.isSameDay(today, cardDate)) {
            card.classList.add('today');
        }
        
        // Check if completed
        if (dayData.completed) {
            card.classList.add('completed');
        }

        const activityIcon = this.getActivityIcon(dayData.activity);
        const activityClass = dayData.activity.toLowerCase().replace(' ', '');
        
        card.innerHTML = `
            <div class="day-header">
                <div class="day-name">${dayData.day}</div>
                <div class="day-date">${this.formatDisplayDate(dayData.date)}</div>
            </div>
            <div class="activity">
                <div class="activity-icon ${activityClass}">
                    <i class="${activityIcon}"></i>
                </div>
                <div class="activity-text">${dayData.activity}</div>
                <div class="activity-time">${this.getActivityTime(dayData.activity)}</div>
            </div>
            ${dayData.type === 'sport' ? `
                <button class="btn ${this.getButtonClass(dayData)}" 
                        onclick="sportsScheduler.toggleCompletion('${this.formatDateKey(dayData.date)}')">
                    <i class="fas ${dayData.completed ? 'fa-check' : 'fa-play'}"></i>
                    ${this.getButtonText(dayData)}
                </button>
            ` : ''}
        `;

        return card;
    }

    getActivityIcon(activity) {
        const icons = {
            'Swim': 'fas fa-swimmer',
            'Gym': 'fas fa-dumbbell',
            'Cycling': 'fas fa-bicycle',
            'Running': 'fas fa-running',
            'Tennis': 'fas fa-table-tennis',
            'Basketball': 'fas fa-basketball-ball',
            'Soccer': 'fas fa-futbol',
            'Yoga': 'fas fa-om',
            'Pilates': 'fas fa-leaf',
            'Boxing': 'fas fa-fist-raised',
            'Dancing': 'fas fa-music',
            'Rest Day': 'fas fa-bed'
        };
        return icons[activity] || 'fas fa-question';
    }

    getActivityTime(activity) {
        const times = {
            'Swim': '45 min',
            'Gym': '60 min',
            'Cycling': '30 min',
            'Running': '30 min',
            'Tennis': '45 min',
            'Basketball': '60 min',
            'Soccer': '60 min',
            'Yoga': '45 min',
            'Pilates': '45 min',
            'Boxing': '45 min',
            'Dancing': '45 min',
            'Rest Day': 'All day'
        };
        return times[activity] || '45 min';
    }

    getButtonText(dayData) {
        if (!dayData.completed) {
            return 'Mark Complete';
        }
        
        const today = new Date();
        const activityDate = new Date(dayData.date);
        const isToday = this.isSameDay(today, activityDate);
        const isPastDay = activityDate < today;
        
        if (isPastDay && !isToday) {
            return 'Done Finalized';
        } else {
            return 'Done';
        }
    }

    getButtonClass(dayData) {
        if (!dayData.completed) {
            return 'btn-complete';
        }
        
        const today = new Date();
        const activityDate = new Date(dayData.date);
        const isToday = this.isSameDay(today, activityDate);
        const isPastDay = activityDate < today;
        
        if (isPastDay && !isToday) {
            return 'btn-finalized';
        } else {
            return 'btn-completed';
        }
    }

    async toggleCompletion(dateKey) {
        if (this.schedule[dateKey]) {
            const dayData = this.schedule[dateKey];
            const today = new Date();
            const activityDate = new Date(dayData.date);
            const isToday = this.isSameDay(today, activityDate);
            const isPastDay = activityDate < today;
            
            if (!dayData.completed) {
                // Show attendance modal for marking complete
                this.showAttendanceModal(dateKey);
            } else {
                // Check if it's finalized (more than one day old)
                if (isPastDay && !isToday) {
                    // Cannot edit finalized activities
                    alert('This activity has been finalized and cannot be edited.');
                    return;
                }
                
                // Allow toggling back to incomplete for today or future days
                dayData.completed = false;
                delete dayData.attendance; // Remove attendance data
                // Remove from cloud as well
                if (this.cloudDb && this.cloudDb.enabled) {
                    try {
                        await this.cloudDb.deleteAttendance(dateKey);
                    } catch (e) {
                        console.warn('Failed to delete attendance from Firestore:', e);
                    }
                }
                await this.saveData(); // Save the updated schedule
                
                console.log('Removed attendance data for incomplete activity:', dateKey);
                
                this.displaySchedule();
                this.updateStats();
            }
        }
    }

    updateStats() {
        if (!this.schedule || Object.keys(this.schedule).length === 0) {
            document.getElementById('completedCount').textContent = '0';
            document.getElementById('remainingCount').textContent = '0';
            document.getElementById('completionRate').textContent = '0%';
            return;
        }

        const totalSports = Object.values(this.schedule).filter(day => day.type === 'sport').length;
        const completedSports = Object.values(this.schedule).filter(day => day.type === 'sport' && day.completed).length;
        const remaining = totalSports - completedSports;
        const completionRate = totalSports > 0 ? Math.round((completedSports / totalSports) * 100) : 0;

        document.getElementById('completedCount').textContent = completedSports;
        document.getElementById('remainingCount').textContent = remaining;
        document.getElementById('completionRate').textContent = `${completionRate}%`;
    }

    async clearAllData() {
        if (confirm('Are you sure you want to clear all data? This action cannot be undone.')) {
            if (this.cloudDb && this.cloudDb.enabled) {
                await this.cloudDb.clearAllData();
            }
            this.schedule = {};
            this.completionStatus = {};
            this.currentWeek = null;
            this.displaySchedule();
            this.updateStats();
        }
    }

    async saveData() {
        if (!(this.cloudDb && this.cloudDb.enabled)) {
            alert('Cloud database is not available. Data cannot be saved.');
            return;
        }
        try {
            await this.cloudDb.saveSchedule(this.currentWeek, this.schedule);
            console.log('Data saved to Firestore');
        } catch (e) {
            console.warn('Failed to save to Firestore:', e);
            alert('Failed to save to cloud. Please try again.');
        }
    }

    async saveCompletion(dateKey, completed) {
        if (this.cloudDb && this.cloudDb.enabled) {
            await this.cloudDb.saveCompletion(dateKey, this.currentWeek, completed);
        }
    }

    async loadData() {
        const today = new Date();
        const currentWeekStart = this.getStartOfWeekUTC(today);
        const currentWeekKey = this.formatWeekKey(currentWeekStart);
        this.currentWeek = currentWeekKey;

        // Cloud is the only source of truth
        if (this.cloudDb && this.cloudDb.enabled) {
            try {
                console.log('Loading schedule from Firestore for week:', currentWeekKey);
                const cloudSchedule = await this.cloudDb.getSchedule(currentWeekKey);
                if (cloudSchedule) {
                    this.schedule = cloudSchedule;
                    this.displaySchedule();
                    this.updateStats();
                    return;
                }
            } catch (e) {
                console.warn('Failed to load from Firestore:', e);
            }
        }

        console.log('No existing cloud data; generating new schedule');
        await this.generateCurrentWeek();
    }

    formatDisplayDate(date) {
        return new Date(date).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric'
        });
    }

    isSameDay(date1, date2) {
        return date1.getFullYear() === date2.getFullYear() &&
               date1.getMonth() === date2.getMonth() &&
               date1.getDate() === date2.getDate();
    }

    async exportData(format = 'json') {
        try {
            // Build export payload from in-memory state (cloud is source of truth)
            await this.loadAttendanceRecords();
            const data = {
                schedules: [{
                    weekKey: this.currentWeek,
                    schedule: this.schedule,
                    lastUpdated: new Date().toISOString()
                }],
                completions: Object.keys(this.schedule || {}).map(dateKey => ({
                    dateKey: dateKey,
                    weekKey: this.currentWeek,
                    completed: !!(this.schedule[dateKey] && this.schedule[dateKey].completed),
                    lastUpdated: new Date().toISOString()
                })),
                attendanceRecords: this.attendanceRecords,
                exportDate: new Date().toISOString()
            };
            
            if (format === 'excel') {
                this.exportToExcel(data);
            } else {
                this.exportToJSON(data);
            }
            
        } catch (error) {
            console.error('Export failed:', error);
            alert('Export failed. Please try again. Error: ' + error.message);
        }
    }

    exportToJSON(data) {
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `sports-scheduler-backup-${new Date().toISOString().split('T')[0]}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        alert('JSON data exported successfully!');
    }

    exportToExcel(data) {
        try {
            // Create workbook
            const wb = XLSX.utils.book_new();
            
            // Get the latest schedule
            const latestSchedule = data.schedules[data.schedules.length - 1];
            const schedule = latestSchedule.schedule;
            
            // Prepare schedule data for Excel
            const scheduleData = [
                ['Day', 'Date', 'Activity', 'Type', 'Completed', 'Attendees', 'Completion Time']
            ];
            
            Object.keys(schedule).forEach(dateKey => {
                const dayData = schedule[dateKey];
                const attendees = dayData.attendance ? dayData.attendance.attendees.join(', ') : '';
                const completionTime = dayData.attendance ? new Date(dayData.attendance.timestamp).toLocaleString() : '';
                
                scheduleData.push([
                    dayData.day,
                    dayData.date,
                    dayData.activity,
                    dayData.type,
                    dayData.completed ? 'Yes' : 'No',
                    attendees,
                    completionTime
                ]);
            });
            
            // Create schedule worksheet
            const ws1 = XLSX.utils.aoa_to_sheet(scheduleData);
            ws1['!cols'] = [
                { width: 12 }, // Day
                { width: 12 }, // Date
                { width: 15 }, // Activity
                { width: 10 }, // Type
                { width: 10 }, // Completed
                { width: 30 }, // Attendees
                { width: 20 }  // Completion Time
            ];
            XLSX.utils.book_append_sheet(wb, ws1, 'Schedule');
            
            // Prepare attendance summary
            const attendanceData = [
                ['Date', 'Activity', 'Attendees', 'Completion Time']
            ];
            
            Object.keys(data.attendanceRecords || {}).forEach(dateKey => {
                const record = data.attendanceRecords[dateKey];
                attendanceData.push([
                    record.date,
                    record.activity,
                    record.attendees.join(', '),
                    new Date(record.timestamp).toLocaleString()
                ]);
            });
            
            // Create attendance worksheet
            const ws2 = XLSX.utils.aoa_to_sheet(attendanceData);
            ws2['!cols'] = [
                { width: 12 }, // Date
                { width: 15 }, // Activity
                { width: 30 }, // Attendees
                { width: 20 }  // Completion Time
            ];
            XLSX.utils.book_append_sheet(wb, ws2, 'Attendance');
            
            // Prepare statistics
            const statsData = [
                ['Metric', 'Value'],
                ['Total Activities', Object.keys(schedule).length],
                ['Completed Activities', Object.values(schedule).filter(day => day.completed).length],
                ['Completion Rate', `${Math.round((Object.values(schedule).filter(day => day.completed).length / Object.keys(schedule).length) * 100)}%`],
                ['Total Attendance Records', Object.keys(data.attendanceRecords || {}).length],
                ['Export Date', new Date().toLocaleString()]
            ];
            
            // Create statistics worksheet
            const ws3 = XLSX.utils.aoa_to_sheet(statsData);
            ws3['!cols'] = [
                { width: 25 }, // Metric
                { width: 15 }  // Value
            ];
            XLSX.utils.book_append_sheet(wb, ws3, 'Statistics');
            
            // Export the file
            XLSX.writeFile(wb, `sports-scheduler-${new Date().toISOString().split('T')[0]}.xlsx`);
            alert('Excel file exported successfully!');
            
        } catch (error) {
            console.error('Excel export failed:', error);
            alert('Excel export failed. Please try again. Error: ' + error.message);
        }
    }


    // Attendance Modal Methods
    showAttendanceModal(dateKey) {
        this.currentAttendanceDate = dateKey;
        const dayData = this.schedule[dateKey];
        
        // Populate attendance list
        const attendanceList = document.getElementById('attendanceList');
        attendanceList.innerHTML = '';
        
        this.teamMembers.forEach(member => {
            const item = document.createElement('div');
            item.className = 'attendance-item';
            item.innerHTML = `
                <input type="checkbox" class="attendance-checkbox" id="attendance-${member.replace(' ', '-')}" value="${member}">
                <label for="attendance-${member.replace(' ', '-')}" class="attendance-name">${member}</label>
            `;
            
            // Add click handler for the entire item
            item.addEventListener('click', (e) => {
                if (e.target.type !== 'checkbox') {
                    const checkbox = item.querySelector('.attendance-checkbox');
                    checkbox.checked = !checkbox.checked;
                    item.classList.toggle('checked', checkbox.checked);
                }
            });
            
            // Add change handler for checkbox
            const checkbox = item.querySelector('.attendance-checkbox');
            checkbox.addEventListener('change', () => {
                item.classList.toggle('checked', checkbox.checked);
            });
            
            attendanceList.appendChild(item);
        });
        
        // Show modal
        document.getElementById('attendanceModal').style.display = 'block';
    }

    closeAttendanceModal() {
        document.getElementById('attendanceModal').style.display = 'none';
        this.currentAttendanceDate = null;
    }

    async confirmAttendance() {
        if (!this.currentAttendanceDate) return;
        
        // Get selected attendees
        const checkboxes = document.querySelectorAll('.attendance-checkbox:checked');
        const attendees = Array.from(checkboxes).map(cb => cb.value);
        
        if (attendees.length === 0) {
            alert('Please select at least one person who attended.');
            return;
        }
        
        // Mark as complete and store attendance data in schedule
        this.schedule[this.currentAttendanceDate].completed = true;
        this.schedule[this.currentAttendanceDate].attendance = {
            attendees: attendees,
            timestamp: new Date().toISOString()
        };
        // Save to cloud attendance if available
        if (this.cloudDb && this.cloudDb.enabled) {
            try {
                const day = this.schedule[this.currentAttendanceDate];
                await this.cloudDb.saveAttendance(this.currentAttendanceDate, this.currentWeek, {
                    date: this.currentAttendanceDate,
                    activity: day.activity,
                    attendees: attendees,
                    timestamp: day.attendance.timestamp,
                    status: 'completed'
                });
            } catch (e) {
                console.warn('Failed to save attendance to Firestore:', e);
            }
        }

        // Save the updated schedule to database
        await this.saveData();
        
        console.log('Saved attendance data in schedule:', this.schedule[this.currentAttendanceDate]);
        
        this.closeAttendanceModal();
        this.displaySchedule();
        this.updateStats();
    }


    async loadAttendanceRecords() {
        console.log('Loading attendance records from schedule...');
        
        // Extract attendance records from schedule data
        this.attendanceRecords = {};
        
        Object.keys(this.schedule).forEach(dateKey => {
            const dayData = this.schedule[dateKey];
            if (dayData.completed && dayData.attendance) {
                this.attendanceRecords[dateKey] = {
                    date: dateKey,
                    activity: dayData.activity,
                    attendees: dayData.attendance.attendees,
                    timestamp: dayData.attendance.timestamp,
                    status: 'completed'
                };
            }
        });
        
        console.log('Loaded attendance records from schedule:', this.attendanceRecords);
    }

    async showAttendanceReport() {
        // Load attendance records first
        await this.loadAttendanceRecords();
        
        // Initialize filter options
        this.initializeFilterOptions();
        
        // Show modal first
        document.getElementById('reportModal').style.display = 'block';
        
        // Generate report with current filters
        this.generateFilteredReport();
    }

    initializeFilterOptions() {
        // Populate person filter
        const personFilter = document.getElementById('personFilter');
        personFilter.innerHTML = '<option value="">All People</option>';
        this.teamMembers.forEach(member => {
            const option = document.createElement('option');
            option.value = member;
            option.textContent = member;
            personFilter.appendChild(option);
        });

        // Populate activity filter
        const activityFilter = document.getElementById('activityFilter');
        activityFilter.innerHTML = '<option value="">All Activities</option>';
        const allActivities = [...this.sports, ...this.randomSports];
        const uniqueActivities = [...new Set(allActivities)];
        uniqueActivities.forEach(activity => {
            const option = document.createElement('option');
            option.value = activity;
            option.textContent = activity;
            activityFilter.appendChild(option);
        });

        // Set default date range (last 30 days)
        const today = new Date();
        const thirtyDaysAgo = new Date(today);
        thirtyDaysAgo.setDate(today.getDate() - 30);
        
        document.getElementById('dateFrom').value = thirtyDaysAgo.toISOString().split('T')[0];
        document.getElementById('dateTo').value = today.toISOString().split('T')[0];
    }

    generateFilteredReport() {
        const reportContent = document.getElementById('reportContent');
        reportContent.innerHTML = '';
        
        console.log('Generating report with attendance records:', this.attendanceRecords);
        console.log('Number of attendance records:', Object.keys(this.attendanceRecords).length);
        
        if (Object.keys(this.attendanceRecords).length === 0) {
            console.log('No attendance records found, showing no records message');
            reportContent.innerHTML = '<div class="no-records">No completed activities found. Mark some activities as "Done" to see attendance reports.</div>';
            return;
        }

        // Get filter values
        const dateFrom = document.getElementById('dateFrom').value;
        const dateTo = document.getElementById('dateTo').value;
        const personFilter = document.getElementById('personFilter').value;
        const activityFilter = document.getElementById('activityFilter').value;

        // Filter records - only show completed activities
        let filteredRecords = Object.values(this.attendanceRecords).filter(record => 
            record.status === 'completed'
        );
        
        console.log('Records after status filter:', filteredRecords);
        
        if (dateFrom) {
            filteredRecords = filteredRecords.filter(record => 
                new Date(record.date) >= new Date(dateFrom)
            );
        }
        
        if (dateTo) {
            filteredRecords = filteredRecords.filter(record => 
                new Date(record.date) <= new Date(dateTo)
            );
        }
        
        if (personFilter) {
            filteredRecords = filteredRecords.filter(record => 
                record.attendees.includes(personFilter)
            );
        }
        
        if (activityFilter) {
            filteredRecords = filteredRecords.filter(record => 
                record.activity === activityFilter
            );
        }

        console.log('Final filtered records:', filteredRecords);

        if (filteredRecords.length === 0) {
            console.log('No records match filters, showing no match message');
            reportContent.innerHTML = '<div class="no-records">No completed activities match the current filters.</div>';
            return;
        }

        // Generate statistics
        this.generateReportStatistics(filteredRecords);

        // Group records by week
        const recordsByWeek = {};
        filteredRecords.forEach(record => {
            const weekStart = this.getStartOfWeek(new Date(record.date));
            const weekKey = this.formatWeekKey(weekStart);
            
            if (!recordsByWeek[weekKey]) {
                recordsByWeek[weekKey] = [];
            }
            recordsByWeek[weekKey].push(record);
        });
        
        // Sort weeks by date
        const sortedWeeks = Object.keys(recordsByWeek).sort().reverse();
        
        sortedWeeks.forEach(weekKey => {
            const weekSection = document.createElement('div');
            weekSection.className = 'report-section';
            
            const weekStart = new Date(weekKey);
            const weekEnd = new Date(weekStart);
            weekEnd.setDate(weekStart.getDate() + 6);
            
            weekSection.innerHTML = `
                <h4>Week of ${this.formatDisplayDate(weekStart)} - ${this.formatDisplayDate(weekEnd)}</h4>
            `;
            
            // Sort records by date
            const weekRecords = recordsByWeek[weekKey].sort((a, b) => new Date(a.date) - new Date(b.date));
            
            weekRecords.forEach(record => {
                const recordDiv = document.createElement('div');
                recordDiv.className = 'attendance-record';
                
                const attendeesHtml = record.attendees.map(attendee => 
                    `<span class="attendee-tag">${attendee}</span>`
                ).join('');
                
                recordDiv.innerHTML = `
                    <div class="record-header">
                        <span class="record-date">${this.formatDisplayDate(new Date(record.date))}</span>
                        <span class="record-activity">${record.activity}</span>
                    </div>
                    <div class="record-attendees">
                        ${attendeesHtml}
                    </div>
                `;
                
                weekSection.appendChild(recordDiv);
            });
            
            reportContent.appendChild(weekSection);
        });
    }

    generateReportStatistics(records) {
        const reportContent = document.getElementById('reportContent');
        
        // Calculate statistics
        const totalSessions = records.length;
        const totalAttendances = records.reduce((sum, record) => sum + record.attendees.length, 0);
        const uniquePeople = new Set();
        records.forEach(record => {
            record.attendees.forEach(attendee => uniquePeople.add(attendee));
        });
        
        const avgAttendance = totalSessions > 0 ? (totalAttendances / totalSessions).toFixed(1) : 0;
        
        // Create statistics section
        const statsSection = document.createElement('div');
        statsSection.className = 'report-stats';
        statsSection.innerHTML = `
            <div class="stat-item">
                <span class="stat-number">${totalSessions}</span>
                <span class="stat-label">Total Sessions</span>
            </div>
            <div class="stat-item">
                <span class="stat-number">${totalAttendances}</span>
                <span class="stat-label">Total Attendances</span>
            </div>
            <div class="stat-item">
                <span class="stat-number">${uniquePeople.size}</span>
                <span class="stat-label">Active People</span>
            </div>
            <div class="stat-item">
                <span class="stat-number">${avgAttendance}</span>
                <span class="stat-label">Avg per Session</span>
            </div>
        `;
        
        reportContent.appendChild(statsSection);
    }

    applyFilters() {
        this.generateFilteredReport();
    }

    clearFilters() {
        // Reset all filters
        document.getElementById('dateFrom').value = '';
        document.getElementById('dateTo').value = '';
        document.getElementById('personFilter').value = '';
        document.getElementById('activityFilter').value = '';
        
        // Regenerate report
        this.generateFilteredReport();
    }

    closeReportModal() {
        document.getElementById('reportModal').style.display = 'none';
    }

    // Activity Management Methods
    showActivityModal() {
        this.populateActivityList();
        document.getElementById('activityModal').style.display = 'block';
    }

    closeActivityModal() {
        document.getElementById('activityModal').style.display = 'none';
    }

    populateActivityList() {
        const activityList = document.getElementById('activityList');
        activityList.innerHTML = '';

        this.customActivities.forEach((activity, index) => {
            const activityItem = document.createElement('div');
            activityItem.className = 'activity-item';
            activityItem.innerHTML = `
                <span class="activity-name">${activity}</span>
                <div class="activity-actions">
                    <button class="btn-remove" onclick="sportsScheduler.removeActivity(${index})">
                        <i class="fas fa-trash"></i> Remove
                    </button>
                </div>
            `;
            activityList.appendChild(activityItem);
        });

        // Populate random activities
        const randomList = document.getElementById('randomActivityList');
        randomList.innerHTML = '';
        const source = this.getRandomActivitiesSource();
        source.forEach((activity, index) => {
            const item = document.createElement('div');
            item.className = 'activity-item';
            item.innerHTML = `
                <span class="activity-name">${activity}</span>
                <div class="activity-actions">
                    <button class="btn-remove" onclick="sportsScheduler.removeRandomActivity(${index})">
                        <i class="fas fa-trash"></i> Remove
                    </button>
                </div>
            `;
            randomList.appendChild(item);
        });
    }

    addNewActivity() {
        const input = document.getElementById('newActivityName');
        const activityName = input.value.trim();

        if (!activityName) {
            alert('Please enter an activity name.');
            return;
        }

        if (this.customActivities.includes(activityName)) {
            alert('This activity already exists.');
            return;
        }

        this.customActivities.push(activityName);
        this.populateActivityList();
        input.value = '';
        
        // Persist to cloud settings
        this.saveCustomActivities();
    }

    removeActivity(index) {
        if (this.customActivities.length <= 1) {
            alert('You must have at least one activity.');
            return;
        }

        if (confirm(`Are you sure you want to remove "${this.customActivities[index]}"?`)) {
            this.customActivities.splice(index, 1);
            this.populateActivityList();
            this.saveCustomActivities();
        }
    }

    async saveCustomActivities() {
        if (this.cloudDb && this.cloudDb.enabled) {
            await this.cloudDb.saveSettings({ customActivities: this.customActivities });
        }
    }

    async loadCustomActivities() {
        // Maintained for compatibility; actual load happens via loadSettingsFromCloud
        return;
    }

    // Random activities management
    addNewRandomActivity() {
        const input = document.getElementById('newRandomActivityName');
        const name = input.value.trim();
        if (!name) {
            alert('Please enter a random activity name.');
            return;
        }
        const list = this.getRandomActivitiesSource();
        if (list.includes(name)) {
            alert('This random activity already exists.');
            return;
        }
        list.push(name);
        this.customRandomActivities = list;
        this.populateActivityList();
        input.value = '';
        this.saveCustomRandomActivities();
    }

    removeRandomActivity(index) {
        const list = this.getRandomActivitiesSource();
        if (list.length <= 1) {
            alert('You must have at least one random activity.');
            return;
        }
        if (confirm(`Remove random activity "${list[index]}"?`)) {
            list.splice(index, 1);
            this.customRandomActivities = list;
            this.populateActivityList();
            this.saveCustomRandomActivities();
        }
    }

    getRandomActivitiesSource() {
        return this.customRandomActivities && Array.isArray(this.customRandomActivities) && this.customRandomActivities.length > 0
            ? this.customRandomActivities
            : [...this.randomSports];
    }

    async saveCustomRandomActivities() {
        if (this.cloudDb && this.cloudDb.enabled) {
            await this.cloudDb.saveSettings({ customRandomActivities: this.customRandomActivities });
        }
    }

    async loadCustomRandomActivities() {
        // Maintained for compatibility; actual load happens via loadSettingsFromCloud
        return;
    }

    async loadSettingsFromCloud() {
        if (this.cloudDb && this.cloudDb.enabled) {
            try {
                const settings = await this.cloudDb.getSettings();
                if (settings.customActivities && Array.isArray(settings.customActivities) && settings.customActivities.length > 0) {
                    this.customActivities = settings.customActivities;
                }
                if (settings.customRandomActivities && Array.isArray(settings.customRandomActivities) && settings.customRandomActivities.length > 0) {
                    this.customRandomActivities = settings.customRandomActivities;
                }
            } catch (e) {
                console.warn('Failed to load settings from Firestore:', e);
            }
        }
    }

    // Clear Data Modal Methods
    showClearDataModal() {
        // Reset and set default labels for destructive action
        document.getElementById('adminUsername').value = '';
        document.getElementById('adminPassword').value = '';
        const modal = document.getElementById('clearDataModal');
        modal.querySelector('.modal-header h3').innerHTML = '<i class="fas fa-exclamation-triangle"></i> Clear All Data';
        modal.querySelector('.warning-message p').textContent = 'This action will permanently delete all schedule data, completion status, and attendance records. This cannot be undone!';
        const confirmBtn = document.getElementById('confirmClear');
        confirmBtn.innerHTML = '<i class="fas fa-trash"></i> Clear All Data';
        // Bind one-time handlers for this modal usage
        const cancelBtn = document.getElementById('cancelClear');
        const onCancel = () => {
            modal.style.display = 'none';
            cancelBtn.removeEventListener('click', onCancel);
            confirmBtn.removeEventListener('click', onConfirm);
        };
        const onConfirm = async () => {
            await this.confirmClearData();
            cancelBtn.removeEventListener('click', onCancel);
            confirmBtn.removeEventListener('click', onConfirm);
        };
        cancelBtn.addEventListener('click', onCancel);
        confirmBtn.addEventListener('click', onConfirm);
        modal.style.display = 'block';
    }

    closeClearDataModal() {
        document.getElementById('clearDataModal').style.display = 'none';
    }

    async confirmClearData() {
        const username = document.getElementById('adminUsername').value;
        const password = document.getElementById('adminPassword').value;

        if (username !== this.adminCredentials.username || password !== this.adminCredentials.password) {
            alert('Invalid username or password.');
            return;
        }

        if (confirm('Are you absolutely sure you want to clear ALL data? This action cannot be undone!')) {
            await this.clearAllData();
            this.closeClearDataModal();
            alert('All data has been cleared.');
        }
    }

    // Shared admin auth prompt for protected actions
    async promptAdminAuth(options = {}) {
        // Reuse the clear data modal for credentials input
        return new Promise((resolve) => {
            const modal = document.getElementById('clearDataModal');
            const usernameEl = document.getElementById('adminUsername');
            const passwordEl = document.getElementById('adminPassword');
            const cancelBtn = document.getElementById('cancelClear');
            const confirmBtn = document.getElementById('confirmClear');
            const headerTitle = modal.querySelector('.modal-header h3');
            const warningPara = modal.querySelector('.warning-message p');

            // Temporarily change confirm button behavior
            const originalHandler = confirmBtn.onclick;
            const cleanup = () => {
                confirmBtn.onclick = originalHandler;
                cancelBtn.removeEventListener('click', onCancel);
                window.removeEventListener('click', outsideClickHandler);
                // Restore destructive labels after custom prompt closes
                headerTitle.innerHTML = '<i class="fas fa-exclamation-triangle"></i> Clear All Data';
                warningPara.textContent = 'This action will permanently delete all schedule data, completion status, and attendance records. This cannot be undone!';
                confirmBtn.innerHTML = '<i class="fas fa-trash"></i> Clear All Data';
            };

            const onCancel = () => {
                modal.style.display = 'none';
                cleanup();
                resolve(false);
            };

            const outsideClickHandler = (e) => {
                if (e.target === modal) {
                    onCancel();
                }
            };

            // Apply custom labels/messages if provided
            if (options.titleHtml) headerTitle.innerHTML = options.titleHtml;
            if (options.message) warningPara.textContent = options.message;
            if (options.confirmHtml) confirmBtn.innerHTML = options.confirmHtml;

            confirmBtn.onclick = async () => {
                const username = usernameEl.value;
                const password = passwordEl.value;
                if (username !== this.adminCredentials.username || password !== this.adminCredentials.password) {
                    alert('Invalid username or password.');
                    return;
                }
                modal.style.display = 'none';
                cleanup();
                resolve(true);
            };

            cancelBtn.addEventListener('click', onCancel);
            window.addEventListener('click', outsideClickHandler);

            // Reset inputs and open
            usernameEl.value = '';
            passwordEl.value = '';
            modal.style.display = 'block';
        });
    }

}

// Initialize the application
let sportsScheduler;

document.addEventListener('DOMContentLoaded', () => {
    sportsScheduler = new SportsScheduler();
});

// Add some CSS for the no-schedule message
const style = document.createElement('style');
style.textContent = `
    .no-schedule {
        grid-column: 1 / -1;
        text-align: center;
        padding: 40px;
        color: #666;
        font-size: 1.2rem;
        background: linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%);
        border-radius: 15px;
    }
`;
document.head.appendChild(style);
