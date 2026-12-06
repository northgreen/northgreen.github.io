;;; export.el --- Isolated Hexo Org HTML export -*- lexical-binding: t; -*-

(require 'json)
(require 'org)
(require 'ox-html)

(set-language-environment "UTF-8")
(setq coding-system-for-read 'utf-8-unix
      coding-system-for-write 'utf-8-unix)
(set-terminal-coding-system 'utf-8-unix)
(set-keyboard-coding-system 'utf-8-unix)

(defvar hexo-org-source)
(defvar hexo-org-links)

(defun hexo-org-link-export (url description backend _info)
  (when (org-export-derived-backend-p backend 'html)
    (format "<a href=\"%s\">%s</a>"
            (org-html-encode-plain-text url)
            (or description (org-html-encode-plain-text url)))))

(org-link-set-parameters "hexo" :export #'hexo-org-link-export)

(defun hexo-org-web-file-link (html _backend _info)
  ;; Org emits file:/// for absolute file links; website-root assets use / paths.
  ;; This filter only sees exported links, never literal source/example content.
  (replace-regexp-in-string "\\(\\(?:href\\|src\\)=\"\\)file://" "\\1" html t))

(defun hexo-org-rewrite-link (link)
  (when (and (equal (org-element-property :type link) "file")
             (string-match-p "\\.\\(?:org\\|md\\)\\'"
                             (downcase (org-element-property :path link))))
    (let* ((target (expand-file-name (org-element-property :path link)
                                     (file-name-directory hexo-org-source)))
           (url (cdr (assoc target hexo-org-links)))
           (search (org-element-property :search-option link)))
      (unless url (error "ORG_LINK_MISSING: article %s was not found" target))
      (when (and search (not (string-match-p "\\`#[^[:space:]#]+\\'" search)))
        (error "ORG_LINK_SEARCH: unsupported search suffix ::%s (use ::#CUSTOM_ID)" search))
      (org-element-put-property link :type "hexo")
      (org-element-put-property link :path (concat url (when search (concat "#" (url-hexify-string (substring search 1))))))
      (org-element-put-property link :search-option nil))))

(defun hexo-org-heading-key (headline)
  (let ((titles (list (org-element-property :raw-value headline)))
        (parent (org-element-property :parent headline)))
    (while parent
      (when (eq (org-element-type parent) 'headline)
        (push (org-element-property :raw-value parent) titles))
      (setq parent (org-element-property :parent parent)))
    (mapconcat #'identity titles "/")))

(defun hexo-org-prepare-tree (tree _backend _info)
  (let ((counts (make-hash-table :test #'equal))
        (ids (make-hash-table :test #'equal)))
    (org-element-map tree 'headline
      (lambda (headline)
        (let* ((key (hexo-org-heading-key headline))
               (count (1+ (gethash key counts 0)))
               (id (or (org-element-property :CUSTOM_ID headline)
                       (concat "org-" (substring (secure-hash 'sha1 (format "%s:%d" key count)) 0 16)))))
          (when (gethash id ids) (error "ORG_CUSTOM_ID: duplicate heading ID %s" id))
          (puthash key count counts)
          (puthash id t ids)
          (org-element-put-property headline :CUSTOM_ID id)))))
  (org-element-map tree 'link #'hexo-org-rewrite-link)
  tree)

(defun hexo-org-export (request)
  (let ((hexo-org-source (alist-get 'source request))
        (hexo-org-links (alist-get 'links request))
        (org-export-use-babel nil)
        (org-export-allow-bind-keywords nil)
        (org-html-htmlize-output-type nil)
        (org-export-with-broken-links nil)
         (org-export-filter-parse-tree-functions '(hexo-org-prepare-tree))
         (org-export-filter-link-functions '(hexo-org-web-file-link))
        (org-export-show-temporary-export-buffer nil))
    (with-temp-buffer
      (insert (alist-get 'text request))
      (org-mode)
      (org-export-as 'html nil nil t
                     '(:with-title nil :with-toc nil :section-numbers nil
                       :html-head-include-default-style nil
                       :html-head-include-scripts nil)))))

(condition-case error-data
    (let* ((json-object-type 'alist)
           (json-key-type 'symbol)
           (request (json-read-from-string (read-string ""))))
      ;; File-name keys must remain strings, independently of the request keys.
      (setf (alist-get 'links request)
            (mapcar (lambda (entry) (cons (symbol-name (car entry)) (cdr entry)))
                    (alist-get 'links request)))
      (princ (hexo-org-export request)))
  (error
   (message "%s" (error-message-string error-data))
   (kill-emacs 1)))
