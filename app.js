document.addEventListener('DOMContentLoaded', async () => {
    // State management
    let cheques = [];
    let currentTab = 'view';

    // Data Migration and Cleanup
    async function cleanupData() {
        try {
            // 1. Migrate from localStorage
            const localData = localStorage.getItem('cheques');
            if (localData) {
                const legacyCheques = JSON.parse(localData);
                for (const cheque of legacyCheques) {
                    await window.DB.saveCheque(cheque);
                }
                localStorage.removeItem('cheques');
            }

            // 2. Remove duplicates by name
            const all = await window.DB.getAllCheques();
            const seen = new Set();
            for (const cheque of all) {
                if (seen.has(cheque.bank.toUpperCase())) {
                    console.log("Removing duplicate:", cheque.bank);
                    await window.DB.deleteCheque(cheque.id);
                } else {
                    seen.add(cheque.bank.toUpperCase());
                }
            }
        } catch (e) {
            console.error("Cleanup failed:", e);
        }
    }

    // Initial Load
    async function loadCheques() {
        await cleanupData();
        cheques = await window.DB.getAllCheques();
        renderBankBadges();
    }

    // DOM Elements
    const navButtons = document.querySelectorAll('.nav-btn');
    const tabContents = document.querySelectorAll('.tab-content');
    const bankSearch = document.getElementById('bank-search');
    const suggestionsList = document.getElementById('suggestions');
    const chequeDisplay = document.getElementById('cheque-display');
    const bankDisplayName = document.getElementById('bank-display-name');
    const bankBadgesContainer = document.getElementById('bank-badges');
    const shareBtn = document.getElementById('share-btn');
    const printBtn = document.getElementById('print-btn');
    const downloadBtn = document.getElementById('download-btn');
    const uploadForm = document.getElementById('upload-form');
    const bankNameInput = document.getElementById('bank-name-input');
    const chequeImageInput = document.getElementById('cheque-image-input');
    const dropZone = document.getElementById('drop-zone');

    // Tab Switching Logic
    navButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const tabId = btn.getAttribute('data-tab');
            switchTab(tabId);
        });
    });

    function switchTab(tabId) {
        currentTab = tabId;
        navButtons.forEach(b => b.classList.toggle('active', b.getAttribute('data-tab') === tabId));
        tabContents.forEach(c => c.classList.toggle('active', c.id === `${tabId}-tab`));
    }

    // Search & Suggestions Logic
    bankSearch.addEventListener('input', (e) => {
        const query = e.target.value.toLowerCase();
        if (query.length < 1) {
            suggestionsList.innerHTML = '';
            return;
        }

        const filtered = cheques.filter(c => c.bank.toLowerCase().includes(query));
        renderSuggestions(filtered);
    });

    function renderSuggestions(matches) {
        suggestionsList.innerHTML = '';
        matches.forEach(match => {
            const div = document.createElement('div');
            div.className = 'suggestion-item';
            div.textContent = match.bank;
            div.onclick = () => {
                bankSearch.value = match.bank;
                displayCheque(match);
                suggestionsList.innerHTML = '';
            };
            suggestionsList.appendChild(div);
        });
    }

    // Drag & Drop for Bank Name (into search box)
    bankSearch.addEventListener('dragenter', () => bankSearch.classList.add('drag-over-input'));
    bankSearch.addEventListener('dragleave', () => bankSearch.classList.remove('drag-over-input'));
    bankSearch.addEventListener('dragover', (e) => e.preventDefault());
    bankSearch.addEventListener('drop', (e) => {
        e.preventDefault();
        bankSearch.classList.remove('drag-over-input');
        const data = e.dataTransfer.getData('text');
        if (data) {
            bankSearch.value = data;
            const match = cheques.find(c => c.bank.toLowerCase() === data.toLowerCase());
            if (match) displayCheque(match);
        }
    });

    function displayCheque(cheque) {
        chequeDisplay.innerHTML = `<img src="${cheque.image}" class="cheque-img" id="current-cheque-img" alt="${cheque.bank} Cheque">`;
        bankDisplayName.textContent = cheque.bank;
        shareBtn.disabled = false;
        
        // Share Logic
        shareBtn.onclick = () => shareCheque(cheque);

        // Print Logic
        printBtn.onclick = () => {
            const printWindow = window.open('', '_blank');
            printWindow.document.write(`<html><body style="display:flex;justify-content:center;align-items:center;"><img src="${cheque.image}" style="max-width:100%;"></body></html>`);
            printWindow.document.close();
            printWindow.focus();
            setTimeout(() => { printWindow.print(); printWindow.close(); }, 500);
        };

        // Download Logic
        downloadBtn.onclick = () => {
            const link = document.createElement('a');
            link.href = cheque.image;
            link.download = `${cheque.bank}_cheque.png`;
            link.click();
        };
    }

    // Clear Storage for testing/reset
    window.clearAllCheques = async () => {
        if (confirm("Are you sure you want to delete ALL saved cheques?")) {
            await window.DB.clearAll();
            location.reload();
        }
    };

    function renderBankBadges() {
        if (!bankBadgesContainer) return;
        bankBadgesContainer.innerHTML = '';
        // Sort cheques to show newest at the top (highest id)
        const sorted = [...cheques].sort((a,b) => b.id - a.id);
        
        sorted.forEach(cheque => {
            const container = document.createElement('div');
            container.className = 'bank-badge-container';

            const badge = document.createElement('div');
            badge.className = 'bank-badge';
            badge.textContent = cheque.bank;
            badge.onclick = () => {
                bankSearch.value = cheque.bank;
                displayCheque(cheque);
            };

            const delBtn = document.createElement('button');
            delBtn.className = 'delete-badge';
            delBtn.innerHTML = '🗑️';
            delBtn.title = 'Remove';
            delBtn.onclick = async (e) => {
                e.stopPropagation(); // Don't click the badge
                const password = prompt("Enter Password to Delete:");
                if (password === '123') {
                    if (confirm(`Are you sure you want to delete ${cheque.bank}?`)) {
                        await window.DB.deleteCheque(cheque.id);
                        cheques = await window.DB.getAllCheques();
                        renderBankBadges();
                    }
                } else if (password !== null) {
                    alert("Incorrect Password!");
                }
            };

            container.appendChild(badge);
            container.appendChild(delBtn);
            bankBadgesContainer.appendChild(container);
        });
    }

    // Upload Logic
    dropZone.onclick = () => chequeImageInput.click();
    
    dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropZone.classList.add('drag-over');
    });

    dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));

    dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropZone.classList.remove('drag-over');
        if (e.dataTransfer.files.length) {
            handleImageSelect(e.dataTransfer.files[0]);
        }
    });

    chequeImageInput.onchange = (e) => {
        if (e.target.files.length) handleImageSelect(e.target.files[0]);
    };

    let selectedImageBase64 = null;

    function handleImageSelect(file) {
        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => {
                // Resize image to max 1200px width/height while maintaining aspect ratio
                const canvas = document.createElement('canvas');
                let width = img.width;
                let height = img.height;
                const maxDim = 1200;

                if (width > height) {
                    if (width > maxDim) {
                        height *= maxDim / width;
                        width = maxDim;
                    }
                } else {
                    if (height > maxDim) {
                        width *= maxDim / height;
                        height = maxDim;
                    }
                }

                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, width, height);

                // Use JPEG with 0.7 quality for significant space savings
                selectedImageBase64 = canvas.toDataURL('image/jpeg', 0.7);
                dropZone.innerHTML = `<img src="${selectedImageBase64}" style="max-height: 100px; border-radius: 8px;"><p>Image Selected (Optimized)</p>`;
            };
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    }

    uploadForm.onsubmit = async (e) => {
        try {
            e.preventDefault();
            if (!selectedImageBase64) return alert('Please select an image');

            const newCheque = {
                id: Date.now(),
                bank: bankNameInput.value,
                image: selectedImageBase64
            };

            cheques.push(newCheque);
            await window.DB.saveCheque(newCheque);
            
            // Refresh global list from database
            cheques = await window.DB.getAllCheques();
            renderBankBadges();
            
            alert('Cheque saved successfully!');
            uploadForm.reset();
            dropZone.innerHTML = '<span>Click or Drag & Drop Cheque Image</span>';
            selectedImageBase64 = null;
            switchTab('view');
        } catch (error) {
            console.error(error);
            if (error.name === 'QuotaExceededError') {
                alert("Storage Full! Cannot save more images. Try uploading a smaller image or clear some existing ones.");
            } else {
                alert("Submit Error: " + error.message);
            }
        }
    };

    // Sharing Logic
    async function shareCheque(cheque) {
        if (!navigator.share) {
            return alert('Sharing is not supported on this device. You can download the image manually.');
        }

        try {
            // 1. Convert Base64 to Blob
            const response = await fetch(cheque.image);
            const blob = await response.blob();

            // 2. Create a File object
            const file = new File([blob], `${cheque.bank}_cheque.png`, { type: blob.type });

            // 3. Prepare Share Data
            const shareData = {
                files: [file],
                title: `Cheque for ${cheque.bank}`,
                text: `Sharing the cheque image for ${cheque.bank}`
            };

            // 4. Validate and Share
            if (navigator.canShare && navigator.canShare(shareData)) {
                await navigator.share(shareData);
            } else {
                // Fallback to text sharing if file sharing is not supported
                await navigator.share({
                    title: `Cheque for ${cheque.bank}`,
                    text: `View cheque for ${cheque.bank}`,
                    url: window.location.href
                });
            }
        } catch (err) {
            console.error('Sharing failed', err);
            // Final fallback
            alert('Sharing failed. Please try downloading the image instead.');
        }
    }

    // Initial Data Pre-population
    async function initDemo() {
        if (cheques.length === 0) {
            // A simple small Base64 placeholder for Global Savings Bank
            const placeholder = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAASwAAACWAQMAAAB6969DAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAADUExURf///6fStpYAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAAXSURBVFjD7cEBDQAAAMKg909tDwcUAAAA+GABpgAByvC7vQAAAABJRU5ErkJggg==";
            const demoCheque = {
                id: 1,
                bank: 'Global Savings Bank',
                image: placeholder
            };
            await window.DB.saveCheque(demoCheque);
            cheques.push(demoCheque);
            renderBankBadges();
        }
    }

    // Start App
    await loadCheques();
    await initDemo();
});
