// React 绑定：沿用 DSH 注入的平台模块（require("react")）。
import * as React from 'react'

const h = React.createElement
const { useState, useEffect, useMemo, useRef, useCallback } = React

export { React, h, useState, useEffect, useMemo, useRef, useCallback }
