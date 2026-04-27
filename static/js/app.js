let currentStockCode = null;
let stockChart = null;
let favoritesList = [];
let stockList = [];

document.addEventListener('DOMContentLoaded', function() {
    initNavigation();
    initEventListeners();
    loadStockList();
    loadFavorites();
});

function initNavigation() {
    const navButtons = document.querySelectorAll('.nav-btn');
    navButtons.forEach(button => {
        button.addEventListener('click', function() {
            navButtons.forEach(btn => btn.classList.remove('active'));
            this.classList.add('active');

            const tabId = this.dataset.tab;
            const tabContents = document.querySelectorAll('.tab-content');
            tabContents.forEach(content => content.classList.remove('active'));
            document.getElementById(tabId).classList.add('active');
        });
    });
}

function initEventListeners() {
    document.getElementById('searchButton').addEventListener('click', searchStocks);
    document.getElementById('searchInput').addEventListener('keypress', function(e) {
        if (e.key === 'Enter') {
            searchStocks();
        }
    });

    document.getElementById('addStockButton').addEventListener('click', addStock);
    document.getElementById('stockCodeInput').addEventListener('keypress', function(e) {
        if (e.key === 'Enter') {
            addStock();
        }
    });

    document.querySelectorAll('.quick-add-btn').forEach(btn => {
        btn.addEventListener('click', function() {
            const code = this.dataset.code;
            document.getElementById('stockCodeInput').value = code;
            addStock();
        });
    });

    document.getElementById('refreshStockList').addEventListener('click', loadStockList);
    document.getElementById('refreshFavorites').addEventListener('click', refreshFavorites);

    document.getElementById('addToFavoritesBtn').addEventListener('click', addToFavorites);
    document.getElementById('removeFromFavoritesBtn').addEventListener('click', removeFromFavorites);

    document.getElementById('cycleSelect').addEventListener('change', function() {
        if (currentStockCode) {
            loadStockChart(currentStockCode);
        }
    });
    document.getElementById('refreshChart').addEventListener('click', function() {
        if (currentStockCode) {
            loadStockChart(currentStockCode);
        }
    });

    const modal = document.getElementById('searchModal');
    const closeBtn = document.querySelector('.close');
    closeBtn.addEventListener('click', function() {
        modal.style.display = 'none';
    });
    window.addEventListener('click', function(e) {
        if (e.target === modal) {
            modal.style.display = 'none';
        }
    });
}

async function searchStocks() {
    const keyword = document.getElementById('searchInput').value.trim();
    if (!keyword) {
        showMessage('请输入搜索关键词', 'error');
        return;
    }

    try {
        const response = await fetch(`/api/stock/search?keyword=${encodeURIComponent(keyword)}`);
        const data = await response.json();

        if (data.success) {
            showSearchResults(data.data);
        } else {
            showMessage('搜索失败: ' + data.message, 'error');
        }
    } catch (error) {
        console.error('搜索错误:', error);
        showMessage('搜索时发生错误', 'error');
    }
}

function showSearchResults(results) {
    const modal = document.getElementById('searchModal');
    const resultsContainer = document.getElementById('searchResults');

    if (results.length === 0) {
        resultsContainer.innerHTML = '<div class="empty-state"><h3>未找到相关股票</h3><p>请尝试使用正确的股票代码或名称</p></div>';
    } else {
        resultsContainer.innerHTML = results.map(stock => `
            <div class="search-result-item" onclick="selectSearchResult('${stock.code}')">
                <div>
                    <span class="search-result-code">${stock.code}</span>
                    <span class="search-result-name">${stock.name}</span>
                </div>
                <span class="search-result-price ${getPriceClass(stock.close, stock.lastClose)}">
                    ${stock.close.toFixed(2)}
                    ${calculateChangePercent(stock.close, stock.lastClose)}
                </span>
            </div>
        `).join('');
    }

    modal.style.display = 'block';
}

function selectSearchResult(code) {
    document.getElementById('searchModal').style.display = 'none';
    showStockDetail(code);
}

async function addStock() {
    const code = document.getElementById('stockCodeInput').value.trim();
    const messageDiv = document.getElementById('addStockMessage');

    if (!code) {
        showMessageInDiv(messageDiv, '请输入股票代码', 'error');
        return;
    }

    if (!code.toUpperCase().endsWith('.SH') && !code.toUpperCase().endsWith('.SZ')) {
        showMessageInDiv(messageDiv, '股票代码格式错误！上海股票以.SH结尾（如：600000.SH），深圳股票以.SZ结尾（如：000001.SZ）', 'error');
        return;
    }

    console.log(`[调试] 准备添加股票: ${code}`);

    try {
        const response = await fetch('/api/stock/add', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ code: code })
        });

        console.log(`[调试] API响应状态: ${response.status}`);
        
        const data = await response.json();
        console.log(`[调试] API响应数据:`, data);

        if (data.success) {
            showMessageInDiv(messageDiv, data.message, 'success');
            document.getElementById('stockCodeInput').value = '';
            loadStockList();
        } else {
            showMessageInDiv(messageDiv, data.message, 'error');
        }
    } catch (error) {
        console.error('添加股票错误:', error);
        showMessageInDiv(messageDiv, '添加股票时发生错误: ' + error.message, 'error');
    }
}

async function loadStockList() {
    const tbody = document.getElementById('stockTableBody');
    tbody.innerHTML = '<tr><td colspan="9" class="loading"><div class="spinner"></div>加载中...</td></tr>';

    try {
        const response = await fetch('/api/stock/list');
        const data = await response.json();

        if (data.success) {
            stockList = data.data;
            renderStockTable(data.data);
        } else {
            tbody.innerHTML = '<tr><td colspan="9" class="empty-state"><h3>加载失败</h3><p>' + data.message + '</p></td></tr>';
        }
    } catch (error) {
        console.error('加载股票列表错误:', error);
        tbody.innerHTML = '<tr><td colspan="9" class="empty-state"><h3>加载失败</h3><p>请检查网络连接</p></td></tr>';
    }
}

function renderStockTable(stocks) {
    const tbody = document.getElementById('stockTableBody');

    if (stocks.length === 0) {
        tbody.innerHTML = '<tr><td colspan="9" class="empty-state"><h3>暂无股票</h3><p>请添加股票到列表中</p></td></tr>';
        return;
    }

    tbody.innerHTML = stocks.map(stock => `
        <tr>
            <td><strong>${stock.code}</strong></td>
            <td>${stock.name}</td>
            <td class="${getPriceClass(stock.close, stock.lastClose)}">${stock.close.toFixed(2)}</td>
            <td class="${getPriceClass(stock.close, stock.lastClose)}">${calculateChangePercent(stock.close, stock.lastClose)}</td>
            <td class="${getPriceClass(stock.close, stock.lastClose)}">${calculateChange(stock.close, stock.lastClose)}</td>
            <td>${stock.open.toFixed(2)}</td>
            <td class="${getPriceClass(stock.high, stock.lastClose)}">${stock.high.toFixed(2)}</td>
            <td class="${getPriceClass(stock.low, stock.lastClose)}">${stock.low.toFixed(2)}</td>
            <td>
                <button onclick="showStockDetail('${stock.code}')" class="action-btn" style="padding: 5px 10px; font-size: 12px;">详情</button>
                <button onclick="removeStock('${stock.code}')" class="action-btn remove-btn" style="padding: 5px 10px; font-size: 12px;">移除</button>
            </td>
        </tr>
    `).join('');
}

async function removeStock(code) {
    if (!confirm('确定要从列表中移除该股票吗？')) {
        return;
    }

    try {
        const response = await fetch('/api/stock/remove', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ code: code })
        });

        const data = await response.json();

        if (data.success) {
            showMessage(data.message, 'success');
            loadStockList();
        } else {
            showMessage(data.message, 'error');
        }
    } catch (error) {
        console.error('移除股票错误:', error);
        showMessage('移除股票时发生错误', 'error');
    }
}

async function loadFavorites() {
    const container = document.getElementById('favoritesContainer');
    container.innerHTML = '<div class="loading"><div class="spinner"></div>加载中...</div>';

    try {
        const response = await fetch('/api/favorites/list');
        const data = await response.json();

        if (data.success) {
            favoritesList = data.data;
            renderFavorites(data.data);
        } else {
            container.innerHTML = '<div class="empty-state"><h3>加载失败</h3><p>' + data.message + '</p></div>';
        }
    } catch (error) {
        console.error('加载自选股错误:', error);
        container.innerHTML = '<div class="empty-state"><h3>加载失败</h3><p>请检查网络连接</p></div>';
    }
}

function renderFavorites(stocks) {
    const container = document.getElementById('favoritesContainer');

    if (stocks.length === 0) {
        container.innerHTML = '<div class="empty-state"><h3>暂无自选股</h3><p>请从股票详情页添加自选股</p></div>';
        return;
    }

    container.innerHTML = stocks.map(stock => `
        <div class="favorite-card">
            <div class="favorite-header">
                <div>
                    <div class="favorite-name">${stock.name}</div>
                    <div class="favorite-code">${stock.code}</div>
                </div>
            </div>
            <div class="favorite-price ${getPriceClass(stock.close, stock.lastClose)}">
                ${stock.close.toFixed(2)}
            </div>
            <div class="favorite-change">
                <span class="${getPriceClass(stock.close, stock.lastClose)}">
                    ${calculateChangePercent(stock.close, stock.lastClose)}
                </span>
                <span class="${getPriceClass(stock.close, stock.lastClose)}">
                    ${calculateChange(stock.close, stock.lastClose)}
                </span>
            </div>
            <div class="favorite-actions">
                <button onclick="showStockDetail('${stock.code}')" class="action-btn">查看详情</button>
                <button onclick="removeFromFavoritesList('${stock.code}')" class="action-btn remove-btn">移除</button>
            </div>
        </div>
    `).join('');
}

async function refreshFavorites() {
    try {
        const response = await fetch('/api/favorites/refresh');
        const data = await response.json();

        if (data.success) {
            favoritesList = data.data;
            renderFavorites(data.data);
            showMessage('自选股数据已刷新', 'success');
        } else {
            showMessage('刷新失败: ' + data.message, 'error');
        }
    } catch (error) {
        console.error('刷新自选股错误:', error);
        showMessage('刷新时发生错误', 'error');
    }
}

async function showStockDetail(code) {
    console.log(`[调试] 准备显示股票详情: ${code}`);
    currentStockCode = code;

    document.querySelectorAll('.nav-btn').forEach(btn => btn.classList.remove('active'));
    document.querySelector('[data-tab="stock-detail"]').classList.add('active');
    document.querySelectorAll('.tab-content').forEach(content => content.classList.remove('active'));
    document.getElementById('stock-detail').classList.add('active');

    try {
        console.log(`[调试] 调用API: /api/stock/info/${code}`);
        const response = await fetch(`/api/stock/info/${code}`);
        console.log(`[调试] API响应状态: ${response.status}`);
        
        const data = await response.json();
        console.log(`[调试] API响应数据:`, data);

        if (data.success) {
            console.log(`[调试] 成功获取股票详情，开始渲染`);
            renderStockDetail(data.data);
            loadStockChart(code);
        } else {
            console.error(`[调试] 获取股票详情失败: ${data.message}`);
            showMessage('获取股票详情失败: ' + data.message, 'error');
        }
    } catch (error) {
        console.error('[调试] 获取股票详情错误:', error);
        showMessage('获取股票详情时发生错误: ' + error.message, 'error');
    }
}

function renderStockDetail(stock) {
    console.log(`[调试] renderStockDetail 接收到的数据:`, stock);
    
    try {
        document.getElementById('detailStockName').textContent = `${stock.name || '-'} (${stock.code || '-'})`;
        document.getElementById('detailCode').textContent = stock.code || '-';
        document.getElementById('detailName').textContent = stock.name || '-';

        const closeEl = document.getElementById('detailClose');
        const close = stock.close !== undefined ? stock.close : 0;
        const lastClose = stock.lastClose !== undefined ? stock.lastClose : close;
        
        closeEl.textContent = close.toFixed(2);
        closeEl.className = 'info-value ' + getPriceClass(close, lastClose);

        const changePercentEl = document.getElementById('detailChangePercent');
        changePercentEl.textContent = calculateChangePercent(close, lastClose);
        changePercentEl.className = 'info-value ' + getPriceClass(close, lastClose);

        const changeEl = document.getElementById('detailChange');
        changeEl.textContent = calculateChange(close, lastClose);
        changeEl.className = 'info-value ' + getPriceClass(close, lastClose);

        document.getElementById('detailOpen').textContent = stock.open !== undefined ? stock.open.toFixed(2) : '-';
        document.getElementById('detailHigh').textContent = stock.high !== undefined ? stock.high.toFixed(2) : '-';
        document.getElementById('detailLow').textContent = stock.low !== undefined ? stock.low.toFixed(2) : '-';
        document.getElementById('detailVolume').textContent = formatVolume(stock.volume || 0);
        document.getElementById('detailAmount').textContent = formatAmount(stock.amount || 0);
        document.getElementById('detailPE').textContent = stock.pe !== undefined ? stock.pe.toFixed(2) : '-';
        document.getElementById('detailTurnover').textContent = stock.turnoverRate !== undefined ? stock.turnoverRate.toFixed(2) + '%' : '-';

        const isFavorite = favoritesList.some(fav => fav.code === stock.code);
        document.getElementById('addToFavoritesBtn').style.display = isFavorite ? 'none' : 'inline-block';
        document.getElementById('removeFromFavoritesBtn').style.display = isFavorite ? 'inline-block' : 'none';
        
        console.log(`[调试] renderStockDetail 渲染完成`);
    } catch (error) {
        console.error('[调试] renderStockDetail 错误:', error);
        showMessage('渲染股票详情时发生错误: ' + error.message, 'error');
    }
}

async function loadStockChart(code) {
    const cycle = document.getElementById('cycleSelect').value;
    const canvas = document.getElementById('stockChart');
    const ctx = canvas.getContext('2d');

    canvas.width = canvas.parentElement.clientWidth - 30;
    canvas.height = 400;

    try {
        const response = await fetch(`/api/stock/history/${code}?cycle=${cycle}&count=200`);
        const data = await response.json();

        if (data.success && data.data.length > 0) {
            renderChart(data.data);
        } else {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.fillStyle = '#808080';
            ctx.font = '16px Microsoft YaHei';
            ctx.textAlign = 'center';
            ctx.fillText('暂无数据', canvas.width / 2, canvas.height / 2);
        }
    } catch (error) {
        console.error('加载K线图错误:', error);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#808080';
        ctx.font = '16px Microsoft YaHei';
        ctx.textAlign = 'center';
        ctx.fillText('加载失败', canvas.width / 2, canvas.height / 2);
    }
}

function renderChart(data) {
    const canvas = document.getElementById('stockChart');
    const ctx = canvas.getContext('2d');

    canvas.width = canvas.parentElement.clientWidth - 30;
    canvas.height = 400;

    const padding = { top: 30, right: 60, bottom: 50, left: 60 };
    const chartWidth = canvas.width - padding.left - padding.right;
    const chartHeight = canvas.height - padding.top - padding.bottom;

    const prices = data.map(d => [d.high, d.low, d.open, d.close]);
    const minPrice = Math.min(...prices.flat());
    const maxPrice = Math.max(...prices.flat());
    const priceRange = maxPrice - minPrice;

    const volumes = data.map(d => d.volume);
    const maxVolume = Math.max(...volumes);

    const candleWidth = Math.max(2, chartWidth / data.length - 1);
    const candleGap = candleWidth / 2;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#1a1a2e';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 5; i++) {
        const y = padding.top + (chartHeight / 5) * i;
        ctx.beginPath();
        ctx.moveTo(padding.left, y);
        ctx.lineTo(canvas.width - padding.right, y);
        ctx.stroke();
    }

    ctx.fillStyle = '#808080';
    ctx.font = '12px Microsoft YaHei';
    ctx.textAlign = 'right';
    for (let i = 0; i <= 5; i++) {
        const price = maxPrice - (priceRange / 5) * i;
        const y = padding.top + (chartHeight / 5) * i;
        ctx.fillText(price.toFixed(2), padding.left - 5, y + 4);
    }

    const showDates = [];
    const dateStep = Math.max(1, Math.floor(data.length / 8));
    for (let i = 0; i < data.length; i += dateStep) {
        showDates.push({ index: i, date: data[i].date });
    }

    ctx.textAlign = 'center';
    showDates.forEach(({ index, date }) => {
        const x = padding.left + index * (chartWidth / data.length) + candleWidth / 2;
        const dateStr = date.length > 10 ? date.substring(5, 10) : date.substring(5);
        ctx.fillText(dateStr, x, canvas.height - padding.bottom + 20);
    });

    const volHeight = chartHeight * 0.2;
    const volStartY = canvas.height - padding.bottom - volHeight;

    data.forEach((d, i) => {
        const x = padding.left + i * (chartWidth / data.length);
        const isUp = d.close >= d.open;

        const openY = padding.top + chartHeight - ((d.open - minPrice) / priceRange) * chartHeight;
        const closeY = padding.top + chartHeight - ((d.close - minPrice) / priceRange) * chartHeight;
        const highY = padding.top + chartHeight - ((d.high - minPrice) / priceRange) * chartHeight;
        const lowY = padding.top + chartHeight - ((d.low - minPrice) / priceRange) * chartHeight;

        const volBarHeight = (d.volume / maxVolume) * volHeight;
        const volY = volStartY + volHeight - volBarHeight;

        ctx.fillStyle = isUp ? '#ff4757' : '#2ed573';
        ctx.fillRect(x + candleGap, volY, candleWidth, volBarHeight);

        ctx.strokeStyle = isUp ? '#ff4757' : '#2ed573';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + candleWidth / 2 + candleGap, highY);
        ctx.lineTo(x + candleWidth / 2 + candleGap, lowY);
        ctx.stroke();

        ctx.fillStyle = isUp ? '#ff4757' : '#2ed573';
        const bodyTop = Math.min(openY, closeY);
        const bodyHeight = Math.abs(closeY - openY) || 1;
        ctx.fillRect(x + candleGap, bodyTop, candleWidth, bodyHeight);
    });
}

async function addToFavorites() {
    if (!currentStockCode) {
        showMessage('请先选择股票', 'error');
        return;
    }

    try {
        const response = await fetch('/api/favorites/add', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ code: currentStockCode })
        });

        const data = await response.json();

        if (data.success) {
            showMessage(data.message, 'success');
            document.getElementById('addToFavoritesBtn').style.display = 'none';
            document.getElementById('removeFromFavoritesBtn').style.display = 'inline-block';
            loadFavorites();
        } else {
            showMessage(data.message, 'error');
        }
    } catch (error) {
        console.error('添加自选股错误:', error);
        showMessage('添加自选股时发生错误', 'error');
    }
}

async function removeFromFavorites() {
    if (!currentStockCode) {
        showMessage('请先选择股票', 'error');
        return;
    }

    await removeFromFavoritesList(currentStockCode);
}

async function removeFromFavoritesList(code) {
    try {
        const response = await fetch('/api/favorites/remove', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ code: code })
        });

        const data = await response.json();

        if (data.success) {
            showMessage(data.message, 'success');
            if (currentStockCode === code) {
                document.getElementById('addToFavoritesBtn').style.display = 'inline-block';
                document.getElementById('removeFromFavoritesBtn').style.display = 'none';
            }
            loadFavorites();
        } else {
            showMessage(data.message, 'error');
        }
    } catch (error) {
        console.error('移除自选股错误:', error);
        showMessage('移除自选股时发生错误', 'error');
    }
}

function getPriceClass(price, comparePrice) {
    if (price > comparePrice) {
        return 'stock-up';
    } else if (price < comparePrice) {
        return 'stock-down';
    }
    return 'stock-flat';
}

function calculateChangePercent(close, lastClose) {
    if (lastClose <= 0) return '0.00%';
    const change = (close - lastClose) / lastClose * 100;
    const sign = change >= 0 ? '+' : '';
    return sign + change.toFixed(2) + '%';
}

function calculateChange(close, lastClose) {
    const change = close - lastClose;
    const sign = change >= 0 ? '+' : '';
    return sign + change.toFixed(2);
}

function formatVolume(volume) {
    if (volume >= 100000000) {
        return (volume / 100000000).toFixed(2) + '亿';
    } else if (volume >= 10000) {
        return (volume / 10000).toFixed(2) + '万';
    }
    return volume.toFixed(0);
}

function formatAmount(amount) {
    if (amount >= 100000000) {
        return (amount / 100000000).toFixed(2) + '亿';
    } else if (amount >= 10000) {
        return (amount / 10000).toFixed(2) + '万';
    }
    return amount.toFixed(0);
}

function showMessage(message, type) {
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${type}`;
    messageDiv.textContent = message;
    messageDiv.style.position = 'fixed';
    messageDiv.style.top = '20px';
    messageDiv.style.right = '20px';
    messageDiv.style.zIndex = '1001';
    messageDiv.style.padding = '15px 25px';
    messageDiv.style.borderRadius = '5px';
    messageDiv.style.fontSize = '14px';
    messageDiv.style.maxWidth = '300px';
    messageDiv.style.boxShadow = '0 4px 15px rgba(0, 0, 0, 0.3)';
    document.body.appendChild(messageDiv);

    setTimeout(() => {
        messageDiv.style.transition = 'opacity 0.3s';
        messageDiv.style.opacity = '0';
        setTimeout(() => {
            if (messageDiv.parentNode) {
                messageDiv.parentNode.removeChild(messageDiv);
            }
        }, 300);
    }, 3000);
}

function showMessageInDiv(div, message, type) {
    div.textContent = message;
    div.className = `message ${type}`;
    div.style.display = 'block';

    setTimeout(() => {
        div.style.opacity = '0';
        setTimeout(() => {
            div.style.display = 'none';
            div.style.opacity = '1';
        }, 300);
    }, 5000);
}
