let rawDataset = [];
let benchmarkResults = [];
let runtimeChart = null;

// Elemen DOM
const csvFileInput = document.getElementById('csvFileInput');
const datasetStatus = document.getElementById('datasetStatus');
const methodSelect = document.getElementById('methodSelect');
const sortColumn = document.getElementById('sortColumn');
const scenarioSelect = document.getElementById('scenarioSelect');
const inputSize = document.getElementById('inputSize');
const runSingleBtn = document.getElementById('runSingleBtn');
const runBenchmarkBtn = document.getElementById('runBenchmarkBtn');
const resultTableBody = document.querySelector('#resultTable tbody');
const previewTableBody = document.querySelector('#previewTable tbody');

// Fungsi Haversine untuk menghitung jarak tempuh (km) dari koordinat toko ke titik antar
function calculateDistanceKm(lat1, lon1, lat2, lon2) {
    const R = 6371; // Radius bumi dalam km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return parseFloat((R * c).toFixed(2));
}

// Memuat file csv
csvFileInput.addEventListener('change', function (e) {
    const file = e.target.files[0];
    if (!file) return;

    datasetStatus.textContent = 'Memuat dataset Amazon Delivery...';
    datasetStatus.style.color = '#ff9900';

    Papa.parse(file, {
        header: true,
        dynamicTyping: true,
        skipEmptyLines: true,
        complete: function (results) {
            rawDataset = results.data
                .filter(row =>
                    row.Order_ID &&
                    typeof row.Delivery_Time === 'number' &&
                    typeof row.Store_Latitude === 'number' &&
                    typeof row.Drop_Latitude === 'number'
                )
                .map(row => ({
                    ...row,
                    distance_km: calculateDistanceKm(
                        Math.abs(row.Store_Latitude),
                        Math.abs(row.Store_Longitude),
                        Math.abs(row.Drop_Latitude),
                        Math.abs(row.Drop_Longitude)
                    )
                }));

            datasetStatus.textContent = `Berhasil memuat ${rawDataset.length.toLocaleString()} data pengiriman`;
            datasetStatus.style.color = '#2ecc71';
            inputSize.max = rawDataset.length;

            runSingleBtn.disabled = false;
            runBenchmarkBtn.disabled = false;
        },
        error: function (err) {
            datasetStatus.textContent = 'Gagal membaca CSV: ' + err.message;
            datasetStatus.style.color = '#e74c3c';
        }
    });
});

// Fungsi partition
function partition(arr, low, high, key) {
    const pivot = arr[high][key];
    let i = low - 1;

    for (let j = low; j < high; j++) {
        if (arr[j][key] <= pivot) {
            i++;
            const temp = arr[i];
            arr[i] = arr[j];
            arr[j] = temp;
        }
    }

    const temp = arr[i + 1];
    arr[i + 1] = arr[high];
    arr[high] = temp;

    return i + 1;
}

// Algoritma quick sort
function quickSortRecursive(arr, low, high, key) {
    if (low < high) {
        const pi = partition(arr, low, high, key);
        quickSortRecursive(arr, low, pi - 1, key);
        quickSortRecursive(arr, pi + 1, high, key);
    }
}


// Algoritma quick sort iteratif, menggunakan explicit stack
function quickSortIterative(arr, low, high, key) {
    const stack = new Array(high - low + 1);
    let top = -1;

    stack[++top] = low;
    stack[++top] = high;

    while (top >= 0) {
        high = stack[top--];
        low = stack[top--];

        const pi = partition(arr, low, high, key);

        if (pi - 1 > low) {
            stack[++top] = low;
            stack[++top] = pi - 1;
        }

        if (pi + 1 < high) {
            stack[++top] = pi + 1;
            stack[++top] = high;
        }
    }
}

// Menyiapkan data sampel dan skenario
function prepareSample(n, key, scenario) {
    let sample = rawDataset.slice(0, n).map(item => ({ ...item }));

    if (scenario === 'sorted') {
        // Data sudah terurut penuh, Worst Case O(n^2)
        sample.sort((a, b) => a[key] - b[key]);
    } else if (scenario === 'nearly_sorted') {
        // Data hampir terurut - urutkan dulu, lalu tukar acak 5% elemen
        sample.sort((a, b) => a[key] - b[key]);
        const swaps = Math.max(1, Math.floor(n * 0.05));
        for (let s = 0; s < swaps; s++) {
            const idx1 = Math.floor(Math.random() * n);
            const idx2 = Math.floor(Math.random() * n);
            const temp = sample[idx1];
            sample[idx1] = sample[idx2];
            sample[idx2] = temp;
        }
    }
    return sample;
}

// Menjalankan satu kali pengujian
function executeTest(n, method, key, scenario) {
    let iterTime = null;
    let recTime = null;
    let sortedOutput = [];

    if (method === 'iterative' || method === 'both') {
        const dataIter = prepareSample(n, key, scenario);
        const startIter = performance.now();
        quickSortIterative(dataIter, 0, dataIter.length - 1, key);
        const endIter = performance.now();
        iterTime = parseFloat((endIter - startIter).toFixed(4));
        sortedOutput = dataIter;
    }

    if (method === 'recursive' || method === 'both') {
        const dataRec = prepareSample(n, key, scenario);
        const startRec = performance.now();
        try {
            quickSortRecursive(dataRec, 0, dataRec.length - 1, key);
            const endRec = performance.now();
            recTime = parseFloat((endRec - startRec).toFixed(4));
            sortedOutput = dataRec;
        } catch (e) {
            recTime = 'Stack Overflow';
        }
    }

    return { n, key, scenario, iterTime, recTime, sortedOutput };
}

// tombol uji tunggal
runSingleBtn.addEventListener('click', () => {
    const n = parseInt(inputSize.value);
    if (isNaN(n) || n < 10 || n > rawDataset.length) {
        alert(`Masukkan ukuran n antara 10 hingga ${rawDataset.length}`);
        return;
    }

    const res = executeTest(n, methodSelect.value, sortColumn.value, scenarioSelect.value);
    benchmarkResults.push(res);
    renderTable();
    renderChart();
    renderPreview(res.sortedOutput, res.key);
});

// tombol uji multi input
runBenchmarkBtn.addEventListener('click', () => {
    const scenario = scenarioSelect.value;
    const key = sortColumn.value;
    const method = methodSelect.value;

    const sizes = scenario === 'sorted'
        ? [100, 500, 1000, 2000, 3000, 4000, 5000]
        : [100, 1000, 5000, 10000, 20000, 30000, 40000];

    benchmarkResults = [];
    let lastOutput = [];

    sizes.forEach(size => {
        if (size <= rawDataset.length) {
            const res = executeTest(size, method, key, scenario);
            benchmarkResults.push(res);
            if (res.sortedOutput.length > 0) lastOutput = res.sortedOutput;
        }
    });

    renderTable();
    renderChart();
    renderPreview(lastOutput, key);
});

// render tabel perbandingan
function renderTable() {
    resultTableBody.innerHTML = '';

    const scenarioLabels = {
        random: 'Average Case (Acak)',
        nearly_sorted: 'Hampir Terurut',
        sorted: 'Worst Case (Terurut)'
    };

    const colLabels = {
        Delivery_Time: 'Waktu Pengiriman',
        distance_km: 'Jarak Tempuh'
    };

    benchmarkResults.forEach(row => {
        const tr = document.createElement('tr');
        const iterDisplay = row.iterTime !== null ? `${row.iterTime} ms` : '-';
        const recDisplay = row.recTime !== null ? (typeof row.recTime === 'number' ? `${row.recTime} ms` : row.recTime) : '-';

        let note = '-';
        if (typeof row.iterTime === 'number' && typeof row.recTime === 'number') {
            const diff = Math.abs(row.iterTime - row.recTime).toFixed(4);
            const faster = row.iterTime < row.recTime ? 'Iteratif lebih cepat' : 'Rekursif lebih cepat';
            note = `${faster} (${diff} ms)`;
        }

        tr.innerHTML = `
            <td>${row.n.toLocaleString()}</td>
            <td>${colLabels[row.key]} — ${scenarioLabels[row.scenario]}</td>
            <td>${iterDisplay}</td>
            <td>${recDisplay}</td>
            <td>${note}</td>
        `;
        resultTableBody.appendChild(tr);
    });
}

// render grafik running time
function renderChart() {
    const ctx = document.getElementById('runtimeChart').getContext('2d');

    if (runtimeChart) {
        runtimeChart.destroy();
    }

    const labels = benchmarkResults.map(r => r.n.toLocaleString());
    const iterData = benchmarkResults.map(r => typeof r.iterTime === 'number' ? r.iterTime : null);
    const recData = benchmarkResults.map(r => typeof r.recTime === 'number' ? r.recTime : null);

    runtimeChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'Quick Sort Iteratif (ms)',
                    data: iterData,
                    borderColor: '#ff9900',
                    backgroundColor: 'rgba(255, 153, 0, 0.2)',
                    borderWidth: 2,
                    tension: 0.2
                },
                {
                    label: 'Quick Sort Rekursif (ms)',
                    data: recData,
                    borderColor: '#3498db',
                    backgroundColor: 'rgba(52, 152, 219, 0.2)',
                    borderWidth: 2,
                    tension: 0.2
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                x: {
                    title: { display: true, text: 'Ukuran Input Paket (n)', color: '#b0bec5' },
                    ticks: { color: '#b0bec5' },
                    grid: { color: '#232f3e' }
                },
                y: {
                    title: { display: true, text: 'Waktu Eksekusi (milidetik)', color: '#b0bec5' },
                    ticks: { color: '#b0bec5' },
                    grid: { color: '#232f3e' }
                }
            },
            plugins: {
                legend: { labels: { color: '#ffffff' } }
            }
        }
    });
}

// render preview hasil urut
function renderPreview(data, key) {
    previewTableBody.innerHTML = '';
    const top10 = data.slice(0, 10);
    const unit = key === 'Delivery_Time' ? ' menit' : ' km';

    top10.forEach((item, idx) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${idx + 1}</td>
            <td>${item.Order_ID}</td>
            <td>${item.Category || '-'}</td>
            <td>${item.Area || '-'} (${item.Vehicle || '-'})</td>
            <td><strong>${item[key]}${unit}</strong></td>
        `;
        previewTableBody.appendChild(tr);
    });
}