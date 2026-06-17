document.addEventListener('DOMContentLoaded', () => {
    // Elements
    const dropZone = document.getElementById('drop-zone');
    const fileInput = document.getElementById('file-input');
    const browseBtn = document.getElementById('browse-btn');
    const editorWorkspace = document.getElementById('editor-workspace');
    
    const imgOriginal = document.getElementById('img-original');
    const imgCompressed = document.getElementById('img-compressed');
    const compressedWrapper = document.getElementById('compressed-wrapper');
    const comparisonContainer = document.getElementById('comparison-container');
    const sliderHandle = document.getElementById('slider-handle');
    
    const originalSizeEl = document.getElementById('original-size');
    const compressedSizeEl = document.getElementById('compressed-size');
    const savingsPercentEl = document.getElementById('savings-percent');
    
    const renameInput = document.getElementById('rename-input');
    const filenameExtEl = document.getElementById('filename-ext');
    const formatSelect = document.getElementById('format-select');
    const qualityRange = document.getElementById('quality-range');
    const qualityVal = document.getElementById('quality-val');
    const qualityControl = document.getElementById('quality-control');
    
    const resizeToggle = document.getElementById('resize-toggle');
    const resizeInputsContainer = document.getElementById('resize-inputs-container');
    const resizeWidth = document.getElementById('resize-width');
    const resizeHeight = document.getElementById('resize-height');
    
    const downloadBtn = document.getElementById('download-btn');
    const resetBtn = document.getElementById('reset-btn');

    // App state
    let activeFile = null;
    let originalImage = new Image();
    let originalWidth = 0;
    let originalHeight = 0;
    let originalAspectRatio = 1;
    let compressedBlob = null;
    let isSliderDragging = false;

    // Format extension mapper
    const extMap = {
        'image/webp': '.webp',
        'image/jpeg': '.jpg',
        'image/png': '.png'
    };

    // Initialize Event Listeners
    browseBtn.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', handleFileSelect);
    
    // Drag & Drop
    dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropZone.classList.add('dragover');
    });
    
    dropZone.addEventListener('dragleave', () => {
        dropZone.classList.remove('dragover');
    });
    
    dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropZone.classList.remove('dragover');
        if (e.dataTransfer.files.length > 0) {
            processFile(e.dataTransfer.files[0]);
        }
    });

    // Control inputs
    formatSelect.addEventListener('change', () => {
        const format = formatSelect.value;
        filenameExtEl.textContent = extMap[format];
        
        // PNG doesn't support lossy compression quality settings in canvas.toBlob / toDataURL
        if (format === 'image/png') {
            qualityControl.style.opacity = '0.3';
            qualityControl.style.pointerEvents = 'none';
        } else {
            qualityControl.style.opacity = '1';
            qualityControl.style.pointerEvents = 'auto';
        }
        
        compressImage();
    });

    qualityRange.addEventListener('input', () => {
        qualityVal.textContent = `${qualityRange.value}%`;
    });

    qualityRange.addEventListener('change', compressImage);

    // Resize controls
    resizeToggle.addEventListener('change', () => {
        const enabled = resizeToggle.checked;
        if (enabled) {
            resizeInputsContainer.classList.remove('disabled');
            resizeWidth.disabled = false;
            resizeHeight.disabled = false;
        } else {
            resizeInputsContainer.classList.add('disabled');
            resizeWidth.disabled = true;
            resizeHeight.disabled = true;
            // Reset to original dimensions
            resizeWidth.value = originalWidth;
            resizeHeight.value = originalHeight;
        }
        compressImage();
    });

    resizeWidth.addEventListener('input', () => {
        if (resizeToggle.checked && resizeWidth.value) {
            resizeHeight.value = Math.round(parseInt(resizeWidth.value) / originalAspectRatio);
            compressImage();
        }
    });

    resizeHeight.addEventListener('input', () => {
        if (resizeToggle.checked && resizeHeight.value) {
            resizeWidth.value = Math.round(parseInt(resizeHeight.value) * originalAspectRatio);
            compressImage();
        }
    });

    // Reset and Download
    resetBtn.addEventListener('click', resetApp);
    downloadBtn.addEventListener('click', downloadOptimizedImage);

    // Comparison slider logic
    sliderHandle.addEventListener('mousedown', (e) => {
        isSliderDragging = true;
        e.preventDefault();
    });

    window.addEventListener('mouseup', () => {
        isSliderDragging = false;
    });

    window.addEventListener('mousemove', (e) => {
        if (!isSliderDragging) return;
        updateSliderPosition(e.clientX);
    });

    // Mobile touch support for slider
    sliderHandle.addEventListener('touchstart', (e) => {
        isSliderDragging = true;
    });

    window.addEventListener('touchend', () => {
        isSliderDragging = false;
    });

    window.addEventListener('touchmove', (e) => {
        if (!isSliderDragging) return;
        updateSliderPosition(e.touches[0].clientX);
    });

    function updateSliderPosition(clientX) {
        const rect = comparisonContainer.getBoundingClientRect();
        let position = clientX - rect.left;
        
        // Constrain within container bounds
        position = Math.max(0, Math.min(position, rect.width));
        
        const percent = (position / rect.width) * 100;
        compressedWrapper.style.width = `${percent}%`;
        sliderHandle.style.left = `${percent}%`;
    }

    // Process uploaded file
    function handleFileSelect(e) {
        if (e.target.files.length > 0) {
            processFile(e.target.files[0]);
        }
    }

    function processFile(file) {
        if (!file.type.startsWith('image/')) {
            alert('Please drop or select a valid image file.');
            return;
        }

        activeFile = file;
        
        // Show file renaming suggestion (without extension)
        const nameWithoutExt = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;
        renameInput.value = `${nameWithoutExt}-optimized`;
        
        const reader = new FileReader();
        reader.onload = (event) => {
            originalImage.onload = () => {
                originalWidth = originalImage.naturalWidth;
                originalHeight = originalImage.naturalHeight;
                originalAspectRatio = originalWidth / originalHeight;

                // Setup inputs
                resizeWidth.value = originalWidth;
                resizeHeight.value = originalHeight;

                imgOriginal.src = event.target.result;
                imgCompressed.src = event.target.result;

                // Show workspace, hide dropzone
                dropZone.style.display = 'none';
                editorWorkspace.style.display = 'block';

                // Display original size
                originalSizeEl.textContent = formatBytes(file.size);

                // Perform initial compression
                compressImage();
            };
            originalImage.src = event.target.result;
        };
        reader.readAsDataURL(file);
    }

    // Client-side Canvas Compression
    function compressImage() {
        if (!activeFile) return;

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');

        // Determine size
        let targetWidth = originalWidth;
        let targetHeight = originalHeight;

        if (resizeToggle.checked) {
            targetWidth = parseInt(resizeWidth.value) || originalWidth;
            targetHeight = parseInt(resizeHeight.value) || originalHeight;
        }

        canvas.width = targetWidth;
        canvas.height = targetHeight;

        // Draw image with new dimensions
        ctx.drawImage(originalImage, 0, 0, targetWidth, targetHeight);

        const format = formatSelect.value;
        const quality = qualityRange.value / 100;

        canvas.toBlob((blob) => {
            if (!blob) return;
            compressedBlob = blob;
            
            // Display compressed size & metrics
            compressedSizeEl.textContent = formatBytes(blob.size);
            
            const savings = ((activeFile.size - blob.size) / activeFile.size) * 100;
            if (savings > 0) {
                savingsPercentEl.textContent = `${savings.toFixed(1)}%`;
                savingsPercentEl.parentElement.classList.add('savings');
            } else {
                savingsPercentEl.textContent = `0%`;
                savingsPercentEl.parentElement.classList.remove('savings');
            }

            // Update compressed image preview src
            if (imgCompressed.src.startsWith('blob:')) {
                URL.revokeObjectURL(imgCompressed.src);
            }
            imgCompressed.src = URL.createObjectURL(blob);
            
        }, format, format === 'image/png' ? undefined : quality);
    }

    // Format bytes to human readable format (KB, MB)
    function formatBytes(bytes, decimals = 2) {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const dm = decimals < 0 ? 0 : decimals;
        const sizes = ['Bytes', 'KB', 'MB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
    }

    // Download Handler
    function downloadOptimizedImage() {
        if (!compressedBlob) return;

        let filename = renameInput.value.trim();
        if (!filename) {
            filename = 'optimized-image';
        }
        
        const format = formatSelect.value;
        const ext = extMap[format];
        
        // Construct standard filename
        if (!filename.endsWith(ext)) {
            filename += ext;
        }

        const link = document.createElement('a');
        link.href = URL.createObjectURL(compressedBlob);
        link.download = filename;
        link.click();
    }

    // Reset app to upload state
    function resetApp() {
        activeFile = null;
        compressedBlob = null;
        fileInput.value = '';
        renameInput.value = '';
        resizeToggle.checked = false;
        resizeInputsContainer.classList.add('disabled');
        resizeWidth.disabled = true;
        resizeHeight.disabled = true;
        
        if (imgCompressed.src.startsWith('blob:')) {
            URL.revokeObjectURL(imgCompressed.src);
        }
        
        editorWorkspace.style.display = 'none';
        dropZone.style.display = 'block';
        
        // Reset slider position
        compressedWrapper.style.width = '50%';
        sliderHandle.style.left = '50%';
    }
});
