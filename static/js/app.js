const DEFAULT_LANG = 'en'
const SUPPORTED_LANG = {
    'en': {
        err: 'Error',
        pepw: 'Please enter password.',
        pwcnbe: 'Password is empty!',
        enpw: 'Enter a new password (keep it empty to remove the current password)',
        pwss: 'Password set successfully.',
        pwrs: 'Password removed successfully.',
        cpys: 'Copied!',
        linkCopied: 'Link copied',
        saving: 'Saving…',
        saved: 'Saved',
        saveFailed: 'Save failed, will retry',
        chars: 'chars',
        lines: 'lines',
        ok: 'OK',
        cancel: 'Cancel',
        noHeading: 'No headings yet. Use Alt+1 / Alt+2 to add one.',
        linkText: 'link text',
    },
    'zh': {
        err: '出错了',
        pepw: '请输入密码',
        pwcnbe: '密码不能为空！',
        enpw: '输入新密码（留空可清除当前密码）',
        pwss: '密码设置成功！',
        pwrs: '密码清除成功！',
        cpys: '已复制',
        linkCopied: '链接已复制',
        saving: '保存中…',
        saved: '已保存',
        saveFailed: '保存失败，稍后重试',
        chars: '字',
        lines: '行',
        ok: '确定',
        cancel: '取消',
        noHeading: '还没有标题，按 Alt+1 / Alt+2 插入',
        linkText: '链接文字',
    }
}

const getI18n = key => {
    const userLang = (navigator.language || navigator.userLanguage || DEFAULT_LANG).split('-')[0]
    const targetLang = Object.keys(SUPPORTED_LANG).find(l => l === userLang) || DEFAULT_LANG
    return SUPPORTED_LANG[targetLang][key]
}

const errHandle = (err) => {
    alert(`${getI18n('err')}: ${err}`)
}

const throttle = (func, delay) => {
    let tid = null

    return (...arg) => {
        if (tid) return;

        tid = setTimeout(() => {
            func(...arg)
            tid = null
        }, delay)
    }
}

// ===== 轻提示 =====
const toast = (text) => {
    let $t = document.querySelector('.toast')
    if (!$t) {
        $t = document.createElement('div')
        $t.className = 'toast'
        document.body.appendChild($t)
    }
    $t.textContent = text
    $t.classList.add('show')
    clearTimeout($t._tid)
    $t._tid = setTimeout(() => $t.classList.remove('show'), 1600)
}

// ===== 密码弹窗（替代 window.prompt，手机上体验更好） =====
const askPassword = (message) => new Promise(resolve => {
    const $m = document.createElement('div')
    $m.className = 'modal pw-modal'
    $m.style.display = 'block'
    $m.innerHTML = `
        <div class="modal-mask"></div>
        <form class="modal-content pw-content">
            <div class="pw-title"></div>
            <input type="password" autocomplete="current-password" />
            <div class="pw-actions">
                <button type="button" class="opt-button pw-cancel"></button>
                <button type="submit" class="opt-button pw-ok"></button>
            </div>
        </form>`
    $m.querySelector('.pw-title').textContent = message
    $m.querySelector('.pw-cancel').textContent = getI18n('cancel')
    $m.querySelector('.pw-ok').textContent = getI18n('ok')
    document.body.appendChild($m)

    const $input = $m.querySelector('input')
    const close = (val) => {
        $m.remove()
        resolve(val)
    }
    $m.querySelector('form').onsubmit = (e) => {
        e.preventDefault()
        close($input.value)
    }
    $m.querySelector('.pw-cancel').onclick = () => close(null)
    $m.querySelector('.modal-mask').onclick = () => close(null)
    $input.onkeydown = (e) => {
        if (e.key === 'Escape') close(null)
    }
    setTimeout(() => $input.focus(), 30)
})

const passwdPrompt = async () => {
    const passwd = await askPassword(getI18n('pepw'))
    if (passwd == null) return;

    if (!passwd.trim()) {
        alert(getI18n('pwcnbe'))
        return passwdPrompt()
    }
    const path = location.pathname
    window.fetch(`${path}/auth`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            passwd,
        }),
    })
        .then(res => res.json())
        .then(res => {
            if (res.err !== 0) {
                errHandle(res.msg)
                return passwdPrompt()
            }
            if (res.data.refresh) {
                window.location.reload()
            }
        })
        .catch(err => errHandle(err))
}

// ===== 渲染 =====
const renderPlain = (node, text) => {
    if (node) {
        node.innerHTML = DOMPurify.sanitize(text)
    }
}

const renderMarkdown = (node, text) => {
    if (node) {
        const parseText = marked.parse(text)
        node.innerHTML = DOMPurify.sanitize(parseText)
        // 代码高亮
        if (window.hljs) {
            node.querySelectorAll('pre code').forEach(el => {
                try {
                    window.hljs.highlightElement(el)
                } catch (e) { /* ignore */ }
            })
        }
    }
}

// ===== 文本编辑工具 =====
const HEADING_RE = /^(#{1,6})[ \t]+/

const replaceRange = (ta, start, end, text) => {
    ta.focus()
    ta.setSelectionRange(start, end)
    // execCommand 能保留浏览器的撤销栈（Ctrl+Z 可撤回），并自动触发 input 事件（自动保存）
    let ok = false
    try {
        ok = document.execCommand('insertText', false, text)
    } catch (e) {
        ok = false
    }
    if (!ok) {
        ta.setRangeText(text, start, end, 'end')
        ta.dispatchEvent(new Event('input', { bubbles: true }))
    }
}

// 取选区覆盖的整行范围
const getLineRange = (ta) => {
    const value = ta.value
    const selStart = ta.selectionStart
    const selEnd = ta.selectionEnd
    const lineStart = value.lastIndexOf('\n', selStart - 1) + 1
    // 选区末尾恰好落在行首时，不把下一行算进去
    const endPos = (selEnd > selStart && value[selEnd - 1] === '\n') ? selEnd - 1 : selEnd
    let lineEnd = value.indexOf('\n', endPos)
    if (lineEnd === -1) lineEnd = value.length
    return { value, selStart, selEnd, lineStart, lineEnd }
}

// 按行改写：transform(lines) => newLines；单行时光标跟着前缀长度变化移动
const transformLines = (ta, transform, prefixRe) => {
    const { value, selStart, selEnd, lineStart, lineEnd } = getLineRange(ta)
    const lines = value.slice(lineStart, lineEnd).split('\n')
    const newLines = transform(lines)
    const newBlock = newLines.join('\n')
    if (newBlock === lines.join('\n')) return;

    replaceRange(ta, lineStart, lineEnd, newBlock)

    if (lines.length === 1) {
        const oldPrefixLen = (lines[0].match(prefixRe) || [''])[0].length
        const newPrefixLen = newLines[0].length - (lines[0].length - oldPrefixLen)
        const delta = newPrefixLen - oldPrefixLen
        const pos = p => Math.max(lineStart + newPrefixLen, p + delta)
        ta.setSelectionRange(pos(selStart), pos(selEnd))
    } else {
        ta.setSelectionRange(lineStart, lineStart + newBlock.length)
    }
}

// 标题：Alt+1 ~ Alt+6。同级再按一次 = 取消；其他级别 = 切换
const applyHeading = (ta, level) => {
    const prefix = '#'.repeat(level) + ' '
    transformLines(ta, lines => {
        const allSameLevel = lines.every(l => {
            const m = l.match(HEADING_RE)
            return m && m[1].length === level
        })
        return lines.map(l => {
            const stripped = l.replace(HEADING_RE, '')
            return allSameLevel ? stripped : prefix + stripped
        })
    }, HEADING_RE)
}

// 无序列表开关
const LIST_RE = /^(\s*)([-*+]|\d+[.)])[ \t]+(\[[ xX]\][ \t]+)?/
const toggleList = (ta) => {
    transformLines(ta, lines => {
        const allList = lines.every(l => LIST_RE.test(l))
        return lines.map(l => allList ? l.replace(LIST_RE, '$1') : '- ' + l.replace(LIST_RE, '$1'))
    }, LIST_RE)
}

// 包裹选区：**粗体**、*斜体*；再按一次取消
const wrapSelection = (ta, mark) => {
    const { selectionStart: s, selectionEnd: e, value } = ta
    const sel = value.slice(s, e)
    const n = mark.length
    if (value.slice(s - n, s) === mark && value.slice(e, e + n) === mark) {
        replaceRange(ta, s - n, e + n, sel)
        ta.setSelectionRange(s - n, e - n)
        return
    }
    replaceRange(ta, s, e, mark + sel + mark)
    ta.setSelectionRange(s + n, e + n)
}

// 链接：选中文字变 [文字](url)，光标停在 url 上
const insertLink = (ta) => {
    const { selectionStart: s, selectionEnd: e, value } = ta
    const sel = value.slice(s, e) || getI18n('linkText')
    const text = `[${sel}](https://)`
    replaceRange(ta, s, e, text)
    const urlStart = s + sel.length + 3
    ta.setSelectionRange(urlStart, urlStart + 'https://'.length)
}

// Tab / Shift+Tab 缩进
const INDENT = '    '
const indentLines = (ta, outdent) => {
    const { selectionStart: s, selectionEnd: e } = ta
    if (!outdent && s === e) {
        replaceRange(ta, s, e, INDENT)
        return
    }
    const re = /^( {1,4}|\t)/
    transformLines(ta, lines => lines.map(l => outdent ? l.replace(re, '') : INDENT + l), /^\s*/)
}

// 回车自动续列表；空列表项回车 = 结束列表
const continueList = (ta) => {
    const { selectionStart: s, selectionEnd: e, value } = ta
    if (s !== e) return false
    const lineStart = value.lastIndexOf('\n', s - 1) + 1
    const line = value.slice(lineStart, s)
    const m = line.match(/^(\s*)([-*+]|(\d+)([.)]))[ \t]+(\[[ xX]\][ \t]+)?/)
    if (!m) return false

    if (line.trim() === m[0].trim()) {
        // 空列表项：删掉标记
        replaceRange(ta, lineStart, s, '')
        return true
    }
    let marker = m[2]
    if (m[3]) marker = (Number(m[3]) + 1) + m[4]
    const task = m[5] ? '[ ] ' : ''
    replaceRange(ta, s, e, `\n${m[1]}${marker} ${task}`)
    return true
}

// 不在代码块里的标题，返回 [{ level, text, pos }]
const parseHeadings = (text) => {
    const result = []
    let pos = 0
    let inFence = false
    text.split('\n').forEach(line => {
        if (/^\s*(```|~~~)/.test(line)) inFence = !inFence
        if (!inFence) {
            const m = line.match(/^(#{1,6})[ \t]+(.+?)[ \t#]*$/)
            if (m) result.push({ level: m[1].length, text: m[2], pos })
        }
        pos += line.length + 1
    })
    return result
}

// 把 textarea 滚动到指定字符位置（用一个隐藏的镜像 div 量高度）
const scrollTextareaTo = (ta, pos) => {
    const cs = window.getComputedStyle(ta)
    const div = document.createElement('div')
    ;['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'paddingLeft', 'paddingRight', 'paddingTop', 'tabSize', 'wordBreak']
        .forEach(k => { div.style[k] = cs[k] })
    div.style.position = 'absolute'
    div.style.visibility = 'hidden'
    div.style.top = '0'
    div.style.left = '-9999px'
    div.style.boxSizing = 'border-box'
    div.style.width = ta.clientWidth + 'px'
    div.style.whiteSpace = 'pre-wrap'
    div.style.overflowWrap = 'break-word'
    div.textContent = ta.value.slice(0, pos) + '\u200b'
    document.body.appendChild(div)
    const h = div.scrollHeight
    div.remove()
    ta.scrollTop = Math.max(0, h - parseFloat(cs.lineHeight || 20) * 2)
}

const countWords = (text) => {
    const chars = text.replace(/\s/g, '').length
    const lines = text ? text.split('\n').length : 0
    return `${chars} ${getI18n('chars')} · ${lines} ${getI18n('lines')}`
}

window.addEventListener('DOMContentLoaded', function () {
    const $body = document.body
    const isMd = $body.dataset.mode === 'md'
    const isEdit = $body.classList.contains('is-edit')
    const $textarea = document.querySelector('#contents')
    const $loading = document.querySelector('#loading')
    const $pwBtn = document.querySelector('.opt-pw')
    const $modeBtn = document.querySelector('.opt-mode > input')
    const $shareBtn = document.querySelector('.opt-share > input')
    const $previewPlain = document.querySelector('#preview-plain')
    const $previewMd = document.querySelector('#preview-md')
    const $shareModal = document.querySelector('.share-modal')
    const $closeBtn = document.querySelector('.share-modal .close-btn')
    const $copyBtn = document.querySelector('.share-modal .opt-button')
    const $shareInput = document.querySelector('.share-modal input')
    const $wordCount = document.querySelector('.word-count')
    const $lastModified = document.querySelector('.last-modified')
    const $layer3 = document.querySelector('.layer_3')

    renderPlain($previewPlain, $textarea.value)
    renderMarkdown($previewMd, $textarea.value)

    const updateCount = () => {
        if ($wordCount) $wordCount.textContent = countWords($textarea.value)
    }
    updateCount()

    // ===== 保存（带状态提示 + 关页面前兜底保存） =====
    let lastSaved = $textarea ? $textarea.value : ''
    let retryTid = null
    const setStatus = (key) => {
        if (!$lastModified) return
        $lastModified.textContent = getI18n(key)
        $lastModified.dataset.status = key
    }

    const save = () => {
        const t = $textarea.value
        if (t === lastSaved) return
        setStatus('saving')
        window.fetch('', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: new URLSearchParams({ t }),
        })
            .then(res => res.json())
            .then(res => {
                if (res.err !== 0) {
                    setStatus('saveFailed')
                    return errHandle(res.msg)
                }
                lastSaved = t
                setStatus('saved')
            })
            .catch(() => {
                // 网络抖动：提示并 5 秒后重试
                setStatus('saveFailed')
                clearTimeout(retryTid)
                retryTid = setTimeout(save, 5000)
            })
    }

    const flushSave = () => {
        if (!isEdit || $textarea.value === lastSaved) return
        const t = $textarea.value
        const body = new URLSearchParams({ t })
        if (navigator.sendBeacon && navigator.sendBeacon(window.location.pathname, body)) {
            lastSaved = t
        } else {
            save()
        }
    }

    if ($textarea && isEdit) {
        const throttledWork = throttle(function () {
            renderMarkdown($previewMd, $textarea.value)
            refreshOutline()
            save()
        }, 1000)
        $textarea.addEventListener('input', function () {
            updateCount()
            throttledWork()
        })
        // 手机切后台、关标签页时立即保存，避免丢最后一句
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'hidden') flushSave()
        })
        window.addEventListener('pagehide', flushSave)
    }
    if ($loading) $loading.style.display = 'none'

    // ===== 快捷键 =====
    if ($textarea && isEdit) {
        $textarea.addEventListener('keydown', function (e) {
            if (e.isComposing || e.keyCode === 229) return; // 输入法组字中不处理
            const mod = e.ctrlKey || e.metaKey

            // Alt+1~6 标题（用 e.code：Mac 上 Option+1 的 key 是 "¡"；不认小键盘，避开 Windows Alt 码）
            if (e.altKey && !mod && !e.shiftKey) {
                const m = /^Digit([1-6])$/.exec(e.code)
                if (m) {
                    e.preventDefault()
                    applyHeading($textarea, Number(m[1]))
                }
                return
            }

            if (e.key === 'Tab' && !mod && !e.altKey) {
                e.preventDefault()
                indentLines($textarea, e.shiftKey)
                return
            }

            if (!isMd) return

            if (mod && !e.altKey && !e.shiftKey) {
                const k = e.key.toLowerCase()
                if (k === 'b') { e.preventDefault(); wrapSelection($textarea, '**') }
                else if (k === 'i') { e.preventDefault(); wrapSelection($textarea, '*') }
                else if (k === 'k') { e.preventDefault(); insertLink($textarea) }
                return
            }

            if (e.key === 'Enter' && !mod && !e.altKey && !e.shiftKey) {
                if (continueList($textarea)) e.preventDefault()
            }
        })
    }

    // ===== 手机端工具栏 =====
    const $toolbar = document.querySelector('.md-toolbar')
    if ($toolbar && $textarea) {
        // 阻止按钮抢走焦点，避免手机键盘收起
        $toolbar.addEventListener('mousedown', function (e) {
            if (e.target.closest('.md-btn')) e.preventDefault()
        })
        const $toggleBtn = $toolbar.querySelector('.md-toggle-preview')
        const togglePreview = (show) => {
            $layer3.classList.toggle('show-preview', show)
            $toggleBtn.classList.toggle('active', show)
            $toggleBtn.textContent = show ? $toggleBtn.dataset.edit : $toggleBtn.dataset.preview
            if (show) {
                renderMarkdown($previewMd, $textarea.value)
                $textarea.blur()
            } else {
                $textarea.focus()
            }
        }
        $toolbar.addEventListener('click', function (e) {
            const btn = e.target.closest('.md-btn')
            if (!btn) return;

            if (btn.classList.contains('md-toggle-preview')) {
                togglePreview(!$layer3.classList.contains('show-preview'))
                return
            }
            if ($layer3.classList.contains('show-preview')) togglePreview(false)
            if (btn.dataset.heading) applyHeading($textarea, Number(btn.dataset.heading))
            else if (btn.dataset.wrap) wrapSelection($textarea, btn.dataset.wrap)
            else if (btn.dataset.list) toggleList($textarea)
        })
    }

    // ===== 顶栏：复制链接 =====
    const $titleBtn = document.querySelector('.topbar-title')
    if ($titleBtn) {
        $titleBtn.onclick = () => {
            Promise.resolve()
                .then(() => clipboardCopy(window.location.href))
                .then(() => toast(getI18n('linkCopied')))
                .catch(() => toast(window.location.href))
        }
    }

    // ===== 顶栏：导出 =====
    const $exportBtn = document.querySelector('.btn-export')
    if ($exportBtn) {
        $exportBtn.onclick = () => {
            const name = ($body.dataset.title || 'note').replace(/[\\/:*?"<>|]/g, '_')
            const blob = new Blob([$textarea.value], { type: 'text/plain;charset=utf-8' })
            const a = document.createElement('a')
            a.href = URL.createObjectURL(blob)
            a.download = `${name}.${isMd ? 'md' : 'txt'}`
            document.body.appendChild(a)
            a.click()
            a.remove()
            setTimeout(() => URL.revokeObjectURL(a.href), 1000)
        }
    }

    // ===== 顶栏：目录 =====
    const $outlineBtn = document.querySelector('.btn-outline')
    const $outlinePanel = document.querySelector('.outline-panel')
    function refreshOutline() {
        if (!$outlinePanel || $outlinePanel.hidden) return
        const headings = parseHeadings($textarea.value)
        $outlinePanel.innerHTML = ''
        if (!headings.length) {
            const empty = document.createElement('div')
            empty.className = 'outline-empty'
            empty.textContent = getI18n('noHeading')
            $outlinePanel.appendChild(empty)
            return
        }
        headings.forEach((h, i) => {
            const item = document.createElement('button')
            item.type = 'button'
            item.className = `outline-item lv${h.level}`
            item.textContent = h.text
            item.onclick = () => {
                const previewVisible = $previewMd && $previewMd.offsetParent !== null
                if (previewVisible) {
                    const target = $previewMd.querySelectorAll('h1,h2,h3,h4,h5,h6')[i]
                    if (target) $previewMd.scrollTop += target.getBoundingClientRect().top - $previewMd.getBoundingClientRect().top - 8
                }
                if (isEdit && $textarea.offsetParent !== null) {
                    $textarea.focus({ preventScroll: true })
                    $textarea.setSelectionRange(h.pos, h.pos)
                    scrollTextareaTo($textarea, h.pos)
                }
                if (window.innerWidth <= 768) $outlinePanel.hidden = true
            }
            $outlinePanel.appendChild(item)
        })
    }
    if ($outlineBtn && $outlinePanel) {
        $outlineBtn.onclick = (e) => {
            e.stopPropagation()
            $outlinePanel.hidden = !$outlinePanel.hidden
            $outlineBtn.classList.toggle('active', !$outlinePanel.hidden)
            refreshOutline()
        }
        document.addEventListener('click', (e) => {
            if (!$outlinePanel.hidden && !$outlinePanel.contains(e.target)) {
                $outlinePanel.hidden = true
                $outlineBtn.classList.remove('active')
            }
        })
    }

    // ===== 桌面端：可拖动的分栏 =====
    const $divider = document.querySelector('.divide-line')
    if ($divider && $layer3 && $previewMd) {
        const KEY = 'scn-split'
        const applySplit = (pct) => {
            pct = Math.min(80, Math.max(20, pct))
            $textarea.style.flex = `0 0 ${pct}%`
            $previewMd.style.flex = '1 1 0'
            $previewMd.style.minWidth = '0'
            return pct
        }
        const saved = parseFloat(localStorage.getItem(KEY))
        if (saved && window.innerWidth > 768) applySplit(saved)

        $divider.addEventListener('pointerdown', (e) => {
            if (window.innerWidth <= 768) return
            e.preventDefault()
            $divider.setPointerCapture(e.pointerId)
            $body.classList.add('dragging')
            const rect = $layer3.getBoundingClientRect()
            let last = null
            const move = (ev) => {
                last = applySplit((ev.clientX - rect.left) / rect.width * 100)
            }
            const up = () => {
                $divider.removeEventListener('pointermove', move)
                $divider.removeEventListener('pointerup', up)
                $body.classList.remove('dragging')
                if (last) localStorage.setItem(KEY, String(last))
            }
            $divider.addEventListener('pointermove', move)
            $divider.addEventListener('pointerup', up)
        })
        $divider.addEventListener('dblclick', () => {
            $textarea.style.flex = ''
            $previewMd.style.flex = ''
            localStorage.removeItem(KEY)
        })
    }

    // ===== 设置密码 =====
    if ($pwBtn) {
        $pwBtn.onclick = async function () {
            const passwd = await askPassword(getI18n('enpw'))
            if (passwd == null) return;

            const path = window.location.pathname
            window.fetch(`${path}/pw`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    passwd: passwd.trim(),
                }),
            })
                .then(res => res.json())
                .then(res => {
                    if (res.err !== 0) {
                        return errHandle(res.msg)
                    }
                    toast(passwd.trim() ? getI18n('pwss') : getI18n('pwrs'))
                    // 设置密码后服务端会清掉登录 cookie，刷新一下让页面状态一致
                    if (passwd.trim()) setTimeout(() => window.location.reload(), 1200)
                })
                .catch(err => errHandle(err))
        }
    }

    if ($modeBtn) {
        $modeBtn.onclick = function (e) {
            const toMd = e.target.checked
            flushSave()
            const path = window.location.pathname
            window.fetch(`${path}/setting`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    mode: toMd ? 'md' : 'plain',
                }),
            })
                .then(res => res.json())
                .then(res => {
                    if (res.err !== 0) {
                        return errHandle(res.msg)
                    }

                    window.location.reload()
                })
                .catch(err => errHandle(err))
        }
    }

    if ($shareBtn) {
        $shareBtn.onclick = function (e) {
            const isShare = e.target.checked
            const path = window.location.pathname
            window.fetch(`${path}/setting`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    share: isShare,
                }),
            })
                .then(res => res.json())
                .then(res => {
                    if (res.err !== 0) {
                        return errHandle(res.msg)
                    }

                    if (isShare) {
                        const origin = window.location.origin
                        const url = `${origin}/share/${res.data}`
                        // show modal
                        $shareInput.value = url
                        $shareModal.style.display = 'block'
                    }
                })
                .catch(err => errHandle(err))
        }
    }

    if ($shareModal) {
        $closeBtn.onclick = function () {
            $shareModal.style.display = 'none'
        }
        $copyBtn.onclick = function () {
            clipboardCopy($shareInput.value)
            const originText = $copyBtn.innerHTML
            const originColor = $copyBtn.style.background
            $copyBtn.innerHTML = getI18n('cpys')
            $copyBtn.style.background = 'orange'
            window.setTimeout(() => {
                $shareModal.style.display = 'none'
                $copyBtn.innerHTML = originText
                $copyBtn.style.background = originColor
            }, 1500)
        }
    }
})
