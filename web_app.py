# -*- coding:utf-8 -*-
#! python3

from flask import Flask, render_template, request, jsonify
import json
import os
import requests
from requests.adapters import HTTPAdapter
from datetime import datetime
import threading

app = Flask(__name__)

DATA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'web_data')
STOCK_LIST_FILE = os.path.join(DATA_DIR, 'stock_list.json')
FAVORITES_FILE = os.path.join(DATA_DIR, 'favorites.json')

if not os.path.exists(DATA_DIR):
    os.makedirs(DATA_DIR)

def load_json_file(file_path, default_value):
    if os.path.exists(file_path):
        with open(file_path, 'r', encoding='utf-8') as f:
            return json.load(f)
    return default_value

def save_json_file(file_path, data):
    with open(file_path, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

stock_list = load_json_file(STOCK_LIST_FILE, [])
favorites = load_json_file(FAVORITES_FILE, [])

def http_request(url):
    try:
        s = requests.Session()
        s.mount('http://', HTTPAdapter(max_retries=3))
        response = s.get(url, timeout=10)
        return response.text
    except requests.exceptions.RequestException as e:
        print(f"HTTP请求错误: {e}")
        return None

def get_stock_info(code):
    print(f"\n========== 获取股票信息: {code} ==========")
    url = f"http://www.jjmfc.com:9968/quote?func=price&count=1&codes={code}"
    print(f"请求URL: {url}")
    result = http_request(url)
    
    if not result:
        print("❌ HTTP请求失败，返回None")
        return None
    
    print(f"✅ HTTP请求成功，返回数据长度: {len(result)}")
    print(f"原始数据:\n{result}")
    
    lines = result.strip().split("\r\n")
    print(f"分割后行数: {len(lines)}")
    
    for i, line in enumerate(lines):
        if not line.strip():
            print(f"跳过空行 [{i}]")
            continue
        
        print(f"\n处理行 [{i}]: {line}")
        subStrs = line.split(",")
        print(f"分割后字段数: {len(subStrs)}")
        print(f"字段内容: {subStrs}")
        
        if len(subStrs) >= 15:
            try:
                close = float(subStrs[2])
                lastClose = float(subStrs[8])
                totalShares = float(subStrs[9])
                flowShares = float(subStrs[10])
                
                stock_data = {
                    'code': subStrs[0],
                    'name': subStrs[1],
                    'close': close,
                    'high': float(subStrs[3]),
                    'low': float(subStrs[4]),
                    'open': float(subStrs[5]),
                    'volume': float(subStrs[6]),
                    'amount': float(subStrs[7]),
                    'lastClose': lastClose,
                    'marketValue': totalShares * close,
                    'flowValue': flowShares * close,
                    'pe': float(subStrs[11]) if subStrs[11] else 0,
                    'volumeRatio': float(subStrs[12]) if subStrs[12] else 0,
                    'turnoverRate': float(subStrs[13]) if subStrs[13] else 0,
                    'upperLimit': float(subStrs[14]) if subStrs[14] else 0,
                    'lowerLimit': float(subStrs[15]) if subStrs[15] else 0
                }
                
                print(f"\n✅ 成功解析股票数据:")
                print(f"  代码: {stock_data['code']}")
                print(f"  名称: {stock_data['name']}")
                print(f"  现价: {stock_data['close']}")
                print(f"  昨收: {stock_data['lastClose']}")
                print(f"==========================================\n")
                
                return stock_data
                
            except (ValueError, IndexError) as e:
                print(f"❌ 解析股票数据错误: {e}")
                print(f"   数据行: {line}")
                import traceback
                traceback.print_exc()
                continue
        else:
            print(f"⚠️  字段数不足15，跳过此行")
    
    print(f"\n❌ 无法解析股票 {code} 的数据")
    print(f"==========================================\n")
    return None

def get_stock_history(code, cycle=1440, count=500):
    url = f"http://www.jjmfc.com:9968/quote?func=getkline&code={code}&cycle={cycle}&count={count}"
    if cycle == 0:
        url = f"http://www.jjmfc.com:9968/quote?func=getkline&code={code}&cycle=0&count=240"
    result = http_request(url)
    data_list = []
    if result:
        strs = result.split("\r\n")
        first_open = 0
        if cycle == 0 and len(strs) >= 1:
            fStrs = strs[0].split(" ")
            if len(fStrs) >= 3:
                first_open = float(fStrs[2])
        for i in range(2, len(strs)):
            subStrs = strs[i].split(",")
            if len(subStrs) >= 7:
                data = {}
                if cycle < 1440:
                    dateStr = subStrs[0] + " " + subStrs[1][0:2] + ":" + subStrs[1][2:4] + ":00"
                    data['open'] = float(subStrs[2])
                    data['high'] = float(subStrs[3])
                    data['low'] = float(subStrs[4])
                    data['close'] = float(subStrs[5])
                    data['volume'] = float(subStrs[6])
                    date_obj = datetime.strptime(dateStr, "%Y-%m-%d %H:%M:%S")
                    data['date'] = date_obj.strftime("%Y-%m-%d %H:%M:%S")
                    data['timestamp'] = int(date_obj.timestamp())
                else:
                    data['open'] = float(subStrs[1])
                    data['high'] = float(subStrs[2])
                    data['low'] = float(subStrs[3])
                    data['close'] = float(subStrs[4])
                    data['volume'] = float(subStrs[5])
                    dateStr = subStrs[0]
                    date_obj = datetime.strptime(dateStr, "%Y-%m-%d")
                    data['date'] = date_obj.strftime("%Y-%m-%d")
                    data['timestamp'] = int(date_obj.timestamp())
                data_list.append(data)
    return data_list

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/stock/add', methods=['POST'])
def add_stock():
    data = request.get_json()
    code = data.get('code', '').strip()
    
    if not code:
        return jsonify({'success': False, 'message': '股票代码不能为空'})
    
    for stock in stock_list:
        if stock['code'] == code:
            return jsonify({'success': False, 'message': '该股票已在列表中'})
    
    stock_info = get_stock_info(code)
    if stock_info:
        stock_list.append(stock_info)
        save_json_file(STOCK_LIST_FILE, stock_list)
        return jsonify({'success': True, 'message': '股票添加成功', 'data': stock_info})
    else:
        return jsonify({'success': False, 'message': '无法获取该股票信息，请检查代码是否正确'})

@app.route('/api/stock/remove', methods=['POST'])
def remove_stock():
    global stock_list
    data = request.get_json()
    code = data.get('code', '').strip()
    
    if not code:
        return jsonify({'success': False, 'message': '股票代码不能为空'})
    
    for i, stock in enumerate(stock_list):
        if stock['code'] == code:
            stock_list.pop(i)
            save_json_file(STOCK_LIST_FILE, stock_list)
            return jsonify({'success': True, 'message': '股票已从列表中移除'})
    
    return jsonify({'success': False, 'message': '该股票不在列表中'})

@app.route('/api/stock/list')
def get_stock_list():
    return jsonify({'success': True, 'data': stock_list})

@app.route('/api/stock/search')
def search_stock():
    keyword = request.args.get('keyword', '').strip().lower()
    
    if not keyword:
        return jsonify({'success': True, 'data': []})
    
    results = []
    all_stocks = stock_list + favorites
    
    for stock in all_stocks:
        if keyword in stock['code'].lower() or keyword in stock['name'].lower():
            if stock not in results:
                results.append(stock)
    
    return jsonify({'success': True, 'data': results})

@app.route('/api/stock/info/<code>')
def get_stock_detail(code):
    stock_info = get_stock_info(code)
    if stock_info:
        return jsonify({'success': True, 'data': stock_info})
    else:
        return jsonify({'success': False, 'message': '无法获取该股票信息'})

@app.route('/api/stock/history/<code>')
def get_stock_history_data(code):
    cycle = request.args.get('cycle', '1440')
    count = request.args.get('count', '500')
    
    try:
        cycle = int(cycle)
        count = int(count)
    except ValueError:
        return jsonify({'success': False, 'message': '参数错误'})
    
    history_data = get_stock_history(code, cycle, count)
    return jsonify({'success': True, 'data': history_data})

@app.route('/api/favorites/list')
def get_favorites():
    return jsonify({'success': True, 'data': favorites})

@app.route('/api/favorites/add', methods=['POST'])
def add_favorite():
    data = request.get_json()
    code = data.get('code', '').strip()
    
    if not code:
        return jsonify({'success': False, 'message': '股票代码不能为空'})
    
    for fav in favorites:
        if fav['code'] == code:
            return jsonify({'success': False, 'message': '该股票已在自选股中'})
    
    stock_info = get_stock_info(code)
    if stock_info:
        favorites.append(stock_info)
        save_json_file(FAVORITES_FILE, favorites)
        return jsonify({'success': True, 'message': '已添加到自选股', 'data': stock_info})
    else:
        return jsonify({'success': False, 'message': '无法获取该股票信息'})

@app.route('/api/favorites/remove', methods=['POST'])
def remove_favorite():
    global favorites
    data = request.get_json()
    code = data.get('code', '').strip()
    
    if not code:
        return jsonify({'success': False, 'message': '股票代码不能为空'})
    
    for i, fav in enumerate(favorites):
        if fav['code'] == code:
            favorites.pop(i)
            save_json_file(FAVORITES_FILE, favorites)
            return jsonify({'success': True, 'message': '已从自选股中移除'})
    
    return jsonify({'success': False, 'message': '该股票不在自选股中'})

@app.route('/api/favorites/refresh')
def refresh_favorites():
    global favorites
    updated_favorites = []
    for fav in favorites:
        stock_info = get_stock_info(fav['code'])
        if stock_info:
            updated_favorites.append(stock_info)
        else:
            updated_favorites.append(fav)
    
    favorites = updated_favorites
    save_json_file(FAVORITES_FILE, favorites)
    return jsonify({'success': True, 'message': '自选股数据已刷新', 'data': favorites})

if __name__ == '__main__':
    print("启动股票管理Web应用...")
    print(f"数据目录: {DATA_DIR}")
    print(f"股票列表文件: {STOCK_LIST_FILE}")
    print(f"自选股文件: {FAVORITES_FILE}")
    app.run(debug=True, host='0.0.0.0', port=5000)
