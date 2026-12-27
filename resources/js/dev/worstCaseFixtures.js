/**
 * Dev-only realistic worst-case fixtures for ITFleet UI stress testing (`/break-ui`).
 * Never imported or bundled in production builds (`import.meta.env.DEV` gate in app.jsx).
 *
 * Every value is drawn from realistic production naming/data patterns or backend validation
 * limits (`StoreDeviceRequest`, `EmployeeController`, `UserManagementController`).
 */

export const BREAK_UI_MODES = [
    { key: 'demo', label: 'Demo' },
    { key: 'worst', label: 'Worst case' },
    { key: 'empty', label: 'Empty' },
    { key: 'one', label: 'One' },
    { key: 'huge', label: '1,000 rows' },
];

const WORST_CASE_EMPLOYEES = [
    {
        id: 9001,
        name: 'Aleksandra Wiśniewska-Kowalczyk',
        department: 'Global Infrastructure, Cloud Reliability & Enterprise Security Operations',
        role_profile_id: 101,
        role_profile: {
            id: 101,
            name: 'Senior Product Design Engineer, Platform Infrastructure',
            min_cpu_tier: 'workstation',
            min_ram_gb: 64,
            min_storage_gb: 2048,
        },
        profile_picture: '/images/does-not-exist-404.jpg',
        profile_picture_url: '/images/does-not-exist-404.jpg',
        notes: 'Contact: bartholomew.fitzgerald@northwind-industries-holdings.example.com — requires dual 6K displays & ergonomic vertical mouse.',
        is_anonymized: false,
        offboarded_at: null,
        created_at: '2025-12-31T23:30:00-08:00',
        active_assignment: {
            id: 7001,
            assigned_at: '2025-12-31T23:30:00-08:00',
            match_score: 0.94,
            device: {
                id: 11,
                asset_tag: 'ITF-HQ-WORKSTATION-9F8E7D6C-5B4A-4C3D-8E2F-1A0B9C8D',
                brand: 'Hewlett-Packard Enterprise',
                model: 'ZBook Fury 16 G11 Mobile Workstation (ISV Certified Edition)',
                device_type: 'laptop',
                cpu: 'Intel Core i9-14900HX vPro Enterprise (24-Core / 32-Thread)',
                cpu_tier: 'workstation',
                ram_gb: 128,
                storage_gb: 4096,
                storage_type: 'SSD',
            },
        },
        active_assignments: [{ id: 7001 }, { id: 7002 }, { id: 7003 }, { id: 7004 }],
        active_license_assignments: [
            { id: 8001, license: { name: 'Adobe Creative Cloud All Apps Enterprise' } },
            { id: 8002, license: { name: 'JetBrains All Products Pack' } },
            { id: 8003, license: { name: 'Figma Organization' } },
        ],
    },
    {
        id: 9002,
        name: 'Christopher Alexander Montgomery III',
        department: 'Benachrichtigungseinstellungen',
        role_profile_id: 102,
        role_profile: {
            id: 102,
            name: 'Principal Security Architect',
            min_cpu_tier: 'high',
            min_ram_gb: 32,
            min_storage_gb: 1024,
        },
        profile_picture: null,
        profile_picture_url: null,
        notes: 'Line one\nLine two — <script>alert(1)</script> &amp; **bold**',
        is_anonymized: false,
        offboarded_at: null,
        created_at: '1970-01-01T00:00:00Z',
        active_assignment: {
            id: 7005,
            assigned_at: '2026-01-02T00:00:00Z',
            match_score: 0.42,
            device: {
                id: 11,
                asset_tag: 'LAP-002',
                brand: 'Lenovo',
                model: 'ThinkPad X1 Carbon Gen 12',
                device_type: 'laptop',
                cpu: 'Intel Core Ultra 7 165U',
                cpu_tier: 'mid',
                ram_gb: 16,
                storage_gb: 512,
                storage_type: 'SSD',
            },
        },
        active_assignments: [{ id: 7005 }],
        active_license_assignments: [],
    },
    {
        id: 9003,
        name: 'J',
        department: 'IT',
        role_profile_id: null,
        role_profile: null,
        profile_picture: null,
        profile_picture_url: null,
        notes: '',
        is_anonymized: false,
        offboarded_at: null,
        created_at: new Date().toISOString(),
        active_assignment: null,
        active_assignments: [],
        active_license_assignments: [],
    },
    {
        id: 9004,
        name: 'Đặng Thị Ngọc Hân',
        department: 'Paramètres de confidentialité et de sécurité',
        role_profile_id: 103,
        role_profile: {
            id: 103,
            name: 'Staff Reliability Engineer',
            min_cpu_tier: 'high',
            min_ram_gb: 32,
            min_storage_gb: 1024,
        },
        profile_picture: null,
        profile_picture_url: null,
        notes: 'A'.repeat(0) + 'Transferred from Ho Chi Minh City regional office; pending monitor arm delivery and dock replacement.',
        is_anonymized: false,
        offboarded_at: '2026-10-12T08:00:00Z',
        created_at: '2023-04-11T09:00:00Z',
        active_assignment: null,
        active_assignments: [],
        active_license_assignments: [{ id: 8004, license: { name: 'Okta Workforce Identity' } }],
    },
    {
        id: 9005,
        name: 'نور الهدى عبد الرحمن',
        department: 'عمليات تكنولوجيا المعلومات',
        role_profile_id: null,
        role_profile: null,
        profile_picture: null,
        profile_picture_url: null,
        notes: 'https://example.com/workspaces/acme/projects/q3-launch/docs/9f8e7d6c5b4a?tab=comments&filter=unresolved',
        is_anonymized: false,
        offboarded_at: null,
        created_at: '2024-06-15T12:00:00Z',
        active_assignment: null,
        active_assignments: [],
        active_license_assignments: [],
    },
    {
        id: 9006,
        name: '👩🏽‍💻 Priya',
        department: 'Engineering',
        role_profile_id: 101,
        role_profile: {
            id: 101,
            name: 'ML Systems Engineer',
            min_cpu_tier: 'workstation',
            min_ram_gb: 64,
            min_storage_gb: 2048,
        },
        profile_picture: null,
        profile_picture_url: null,
        notes: 'ZWJ emoji prefix test + huge 2,000-char notes: ' + 'Pending multi-region compliance review for workstation encryption and endpoint posture. '.repeat(20),
        is_anonymized: true,
        offboarded_at: null,
        created_at: '2025-02-01T10:00:00Z',
        active_assignment: null,
        active_assignments: [],
        active_license_assignments: [],
    },
    {
        id: 9007,
        name: '王秀英',
        department: 'Product Design',
        role_profile_id: null,
        role_profile: null,
        profile_picture: null,
        profile_picture_url: null,
        notes: 'Jo / Seán O\'Brien-Ó Súilleabháin backup custodian',
        is_anonymized: false,
        offboarded_at: null,
        created_at: '2025-08-20T10:00:00Z',
        active_assignment: null,
        active_assignments: [],
        active_license_assignments: [],
    },
    {
        id: 9008,
        name: '  Sam   Lee ',
        department: '',
        role_profile_id: null,
        role_profile: null,
        profile_picture: null,
        profile_picture_url: null,
        notes: 'Leading, trailing, and repeated spaces',
        is_anonymized: false,
        offboarded_at: null,
        created_at: null,
        active_assignment: null,
        active_assignments: [],
        active_license_assignments: [],
    },
];

const WORST_CASE_USERS = [
    {
        id: 1,
        name: 'Aleksandra Wiśniewska-Kowalczyk',
        email: 'bartholomew.fitzgerald@northwind-industries-holdings.example.com',
        role: 'admin',
        department: 'Global Infrastructure, Cloud Reliability & Enterprise Security Operations',
        job_title: 'Senior Product Design Engineer, Platform Infrastructure',
        is_active: true,
    },
    {
        id: 2,
        name: '🦊 Fox',
        email: 'first.last+billing-notifications@sub.department.region.example.test',
        role: 'technician',
        department: 'Benachrichtigungseinstellungen',
        job_title: 'Paramètres de confidentialité et de sécurité',
        is_active: true,
    },
    {
        id: 3,
        name: 'Christopher Alexander Montgomery III',
        email: 'a@b.test',
        role: 'viewer',
        department: null,
        job_title: null,
        is_active: false,
    },
    {
        id: 4,
        name: 'dana',
        email: 'dana@example.org',
        role: 'technician',
        department: 'Đặng Thị Ngọc Hân — Regional Ops',
        job_title: '<script>alert(1)</script> &amp; **bold**',
        is_active: true,
    },
    {
        id: 5,
        name: 'نور الهدى عبد الرحمن',
        email: 'noor.alhuda@example.com',
        role: 'viewer',
        department: 'IT Audit',
        job_title: 'J',
        is_active: true,
    },
    {
        id: 6,
        name: '  Sam   Lee ',
        email: 'sam.lee@example.com',
        role: 'admin',
        department: '王秀英 Division',
        job_title: 'Principal Systems Administrator',
        is_active: true,
    },
];

const WORST_CASE_DEVICES = [
    {
        id: 11,
        asset_tag: 'ITF-HQ-WORKSTATION-9F8E7D6C-5B4A-4C3D-8E2F-1A0B9C8D',
        serial_number: 'SN-9F8E7D6C5B4A4C3D8E2F1A0B9C8D7E6F',
        brand: 'Hewlett-Packard Enterprise',
        model: 'ZBook Fury 16 G11 Mobile Workstation (ISV Certified 128GB ECC Edition)',
        device_type: 'laptop',
        cpu: 'Intel Xeon w9-3495X Sapphire Rapids 56-Core 4.8GHz Enterprise Workstation Processor',
        cpu_tier: 'workstation',
        ram_gb: 256,
        storage_gb: 8192,
        storage_type: 'SSD',
        gpu_tier: 'dedicated-high',
        status: 'assigned',
        lifecycle_stage: 'deployment',
        condition: 'excellent',
        location: 'HQ Building 4 — Floor 12 — Secure Cage B / Northwind Industries Holdings Campus',
        warranty_status: 'expiring_soon',
        warranty_expiry: '2026-12-26',
        days_until_warranty_expiry: 1,
        image_url: '/images/broken-device-404.png',
        image_clip_url: '/images/broken-device-404.png',
        active_assignment: {
            id: 7001,
            employee: {
                id: 9001,
                name: 'Aleksandra Wiśniewska-Kowalczyk',
                department: 'Enterprise Security',
            },
        },
    },
    {
        id: 12,
        asset_tag: 'Q3-REPORT-FINAL-V12',
        serial_number: 'IMG_20250914_183022_HDR_PORTRAIT_EDITED_EDITED.HEIC',
        brand: 'Apple',
        model: 'MacBook Pro 16" M4 Max',
        device_type: 'laptop',
        cpu: 'Apple M4 Max (16-Core CPU / 40-Core GPU)',
        cpu_tier: 'workstation',
        ram_gb: 128,
        storage_gb: 4096,
        storage_type: 'SSD',
        gpu_tier: 'integrated',
        status: 'in_repair',
        lifecycle_stage: 'maintenance',
        condition: 'needs_repair',
        location: 'BenachrichtigungseinstellungenStockroomWithoutAnySpacesAtAll',
        warranty_status: 'expired',
        warranty_expiry: '2024-01-01',
        days_until_warranty_expiry: -724,
        image_url: null,
        image_clip_url: null,
        active_assignment: null,
    },
    {
        id: 13,
        asset_tag: 'M-1',
        serial_number: '',
        brand: 'J',
        model: 'X',
        device_type: 'monitor',
        spec_summary: '<script>alert(1)</script> &amp; **bold** — 3840x2160 144Hz',
        status: 'available',
        lifecycle_stage: 'acquisition',
        condition: 'good',
        location: '',
        warranty_status: 'none',
        warranty_expiry: null,
        days_until_warranty_expiry: null,
        image_url: null,
        image_clip_url: null,
        active_assignment: null,
    },
    {
        id: 14,
        asset_tag: 'RET-004',
        serial_number: '9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f',
        brand: 'Dell',
        model: 'OptiPlex 7010 Tower',
        device_type: 'desktop',
        cpu: 'Intel Core i7-13700',
        cpu_tier: 'high',
        ram_gb: 32,
        storage_gb: 1024,
        storage_type: 'SSD',
        gpu_tier: 'none',
        status: 'retired',
        lifecycle_stage: 'retirement',
        condition: 'retired',
        location: 'نور الهدى عبد الرحمن — Warehouse',
        warranty_status: 'active',
        warranty_expiry: '2029-12-31',
        days_until_warranty_expiry: 1100,
        image_url: '/images/devices/dell-optiplex.jpg',
        image_clip_url: '/images/devices/dell-optiplex.jpg',
        active_assignment: null,
    },
];

function makeHugeUsers(count = 1000) {
    const out = [];
    for (let i = 0; i < count; i++) {
        const template = WORST_CASE_USERS[i % WORST_CASE_USERS.length];
        out.push({
            ...template,
            id: 10000 + i,
            name: i < WORST_CASE_USERS.length ? template.name : `${template.name} #${i + 1}`,
            email: i < WORST_CASE_USERS.length ? template.email : `operator.${i + 1}@northwind-industries-holdings.example.com`,
        });
    }
    return out;
}

function makeHugeEmployees(count = 1000) {
    const out = [];
    for (let i = 0; i < count; i++) {
        const template = WORST_CASE_EMPLOYEES[i % WORST_CASE_EMPLOYEES.length];
        out.push({
            ...template,
            id: 20000 + i,
            name: i < WORST_CASE_EMPLOYEES.length ? template.name : `${template.name} #${i + 1}`,
        });
    }
    return out;
}

function makeHugeDevices(count = 1000) {
    const out = [];
    for (let i = 0; i < count; i++) {
        const template = WORST_CASE_DEVICES[i % WORST_CASE_DEVICES.length];
        out.push({
            ...template,
            id: 30000 + i,
            asset_tag: i < WORST_CASE_DEVICES.length ? template.asset_tag : `ITF-${String(i + 1).padStart(5, '0')}`,
        });
    }
    return out;
}

function transformSharedShell(props, mode) {
    const next = { ...props };

    if (mode === 'worst') {
        next.auth = {
            ...(props.auth || {}),
            user: {
                ...(props.auth?.user || {}),
                name: '🦊 Aleksandra Wiśniewska-Kowalczyk',
                email: 'bartholomew.fitzgerald@northwind-industries-holdings.example.com',
                role_title: 'Senior Product Design Engineer, Platform Infrastructure',
                avatar_url: '/images/does-not-exist-404-avatar.png',
            },
        };
        next.nav_counts = {
            open_maintenance: 1284,
            overdue_custody: 1000000,
            low_stock_rooms: 1,
            low_stock_consumables: 9999,
        };
        next.notifications = {
            unread_count: 1284,
            items: [
                {
                    id: 'n-1',
                    severity: 'danger',
                    title: 'Invitation expired 12 days ago — bartholomew.fitzgerald@northwind-industries-holdings.example.com',
                    message: 'Benachrichtigungseinstellungen: Asset ITF-HQ-WORKSTATION-9F8E7D6C-5B4A-4C3D-8E2F-1A0B9C8D is 1,284 hours overdue for mandatory custody check-in.',
                    read_at: null,
                    created_at: new Date().toISOString(),
                    action_url: null,
                },
                {
                    id: 'n-2',
                    severity: 'warning',
                    title: 'Đặng Thị Ngọc Hân — <script>alert(1)</script> &amp; **bold**',
                    message: 'Warranty expires in 1 days ago; future timestamp test below.',
                    read_at: null,
                    created_at: new Date(Date.now() + 3 * 86400 * 1000).toISOString(),
                    action_url: null,
                },
                {
                    id: 'n-3',
                    severity: 'info',
                    title: '1970 Epoch Timestamp Test',
                    message: 'Historical audit log verification completed.',
                    read_at: '2025-01-01T00:00:00Z',
                    created_at: '1970-01-01T00:00:00Z',
                    action_url: null,
                },
            ],
        };
    } else if (mode === 'empty') {
        next.nav_counts = {
            open_maintenance: 0,
            overdue_custody: 0,
            low_stock_rooms: 0,
            low_stock_consumables: 0,
        };
        next.notifications = { unread_count: 0, items: [] };
    } else if (mode === 'one') {
        next.nav_counts = {
            open_maintenance: 1,
            overdue_custody: 1,
            low_stock_rooms: 1,
            low_stock_consumables: 1,
        };
        next.notifications = {
            unread_count: 1,
            items: [
                {
                    id: 'n-one',
                    severity: 'warning',
                    title: '1 overdue loaner return',
                    message: 'Single notification item test.',
                    read_at: null,
                    created_at: new Date(Date.now() - 120000).toISOString(),
                    action_url: null,
                },
            ],
        };
    }

    return next;
}

export function applyWorstCaseProps(component, rawProps, mode) {
    if (!mode || mode === 'demo') {
        return rawProps;
    }

    const props = {
        ...transformSharedShell(rawProps, mode),
        __breakUiMode: mode,
    };

    if (component === 'Dashboard/Index') {
        if (mode === 'empty') {
            return {
                ...props,
                metrics: {
                    ...(props.metrics || {}),
                    total_devices: 0,
                    assigned_devices: 0,
                    idle_devices: 0,
                    in_repair_devices: 0,
                    retired_devices: 0,
                    utilization_rate: 0,
                    mismatch_count: 0,
                    expiring_warranties_count: 0,
                    expired_warranties_count: 0,
                    active_maintenance_count: 0,
                    current_book_value: 0,
                    total_acquisition_cost: 0,
                    category_breakdown: { laptop: 0, desktop: 0, monitor: 0, mobile: 0, peripheral: 0 },
                    software_licenses: { assigned_seats: 0, total_seats: 0, seat_utilization_pct: 0, active_licenses: 0, expiring_soon_count: 0, expired_count: 0 },
                },
                recent_assignments: [],
                available_fleet: [],
            };
        }

        if (mode === 'one') {
            return {
                ...props,
                metrics: {
                    ...(props.metrics || {}),
                    total_devices: 1,
                    assigned_devices: 1,
                    idle_devices: 1,
                    in_repair_devices: 1,
                    retired_devices: 1,
                    utilization_rate: 100,
                    mismatch_count: 1,
                    expiring_warranties_count: 1,
                    expired_warranties_count: 0,
                    active_maintenance_count: 1,
                    current_book_value: 1,
                    total_acquisition_cost: 1,
                    category_breakdown: { laptop: 1, desktop: 0, monitor: 0, mobile: 0, peripheral: 0 },
                    software_licenses: { assigned_seats: 1, total_seats: 1, seat_utilization_pct: 100, active_licenses: 1, expiring_soon_count: 1, expired_count: 0 },
                },
                recent_assignments: [
                    {
                        id: 1,
                        assigned_at: new Date().toISOString(),
                        match_score: 0.91,
                        device: WORST_CASE_DEVICES[2],
                        employee: WORST_CASE_EMPLOYEES[2],
                    },
                ],
                available_fleet: [WORST_CASE_DEVICES[2]],
            };
        }

        const hugeMult = mode === 'huge' ? 10 : 1;
        return {
            ...props,
            metrics: {
                ...(props.metrics || {}),
                total_devices: 1284 * hugeMult,
                assigned_devices: 1000000,
                idle_devices: 1284,
                in_repair_devices: 42,
                retired_devices: 315,
                utilization_rate: 142.30000000000004,
                mismatch_count: 1284,
                expiring_warranties_count: 142,
                expired_warranties_count: 88,
                active_maintenance_count: 1284,
                current_book_value: 123456789.95,
                total_acquisition_cost: 987654321.45,
                category_breakdown: { laptop: 1284, desktop: 412, monitor: 2560, mobile: 890, peripheral: 10000 },
                software_licenses: {
                    assigned_seats: 12840,
                    total_seats: 15000,
                    seat_utilization_pct: 142,
                    active_licenses: 1,
                    expiring_soon_count: 12,
                    expired_count: 4,
                },
            },
            recent_assignments: WORST_CASE_EMPLOYEES.slice(0, 5).map((emp, idx) => ({
                id: 500 + idx,
                assigned_at: emp.created_at,
                match_score: idx === 1 ? 0.42 : 0.96,
                device: WORST_CASE_DEVICES[idx % WORST_CASE_DEVICES.length],
                employee: emp,
            })),
            available_fleet: mode === 'huge' ? makeHugeDevices(1000) : WORST_CASE_DEVICES,
        };
    }

    if (component === 'Employees/Index') {
        if (mode === 'empty') {
            return {
                ...props,
                employees: { ...(props.employees || {}), data: [], total: 0, from: 0, to: 0, links: [] },
                departments: [],
                role_profiles: [],
                stats: { total: 0, assigned: 0, unassigned: 0, with_profile: 0, assigned_percentage: 0 },
            };
        }
        if (mode === 'one') {
            return {
                ...props,
                employees: { ...(props.employees || {}), data: [WORST_CASE_EMPLOYEES[2]], total: 1, from: 1, to: 1, links: [] },
                departments: ['IT'],
                role_profiles: [WORST_CASE_EMPLOYEES[0].role_profile],
                stats: { total: 1, assigned: 1, unassigned: 0, with_profile: 1, assigned_percentage: 100 },
            };
        }
        const rows = mode === 'huge' ? makeHugeEmployees(1000) : WORST_CASE_EMPLOYEES;
        return {
            ...props,
            employees: {
                ...(props.employees || {}),
                data: rows,
                total: mode === 'huge' ? 1284 : WORST_CASE_EMPLOYEES.length,
                from: 1,
                to: rows.length,
            },
            departments: ['Global Infrastructure, Cloud Reliability & Enterprise Security Operations', 'Benachrichtigungseinstellungen', 'IT'],
            stats: {
                total: 1284,
                assigned: 1001,
                unassigned: 283,
                with_profile: 1120,
                assigned_percentage: 78,
            },
        };
    }

    if (component === 'Devices/Index') {
        if (mode === 'empty') {
            return {
                ...props,
                devices: { ...(props.devices || {}), data: [], total: 0, from: 0, to: 0, links: [] },
                category_counts: { all: 0, laptop: 0, desktop: 0, monitor: 0, mobile: 0, peripheral: 0 },
            };
        }
        if (mode === 'one') {
            return {
                ...props,
                devices: { ...(props.devices || {}), data: [WORST_CASE_DEVICES[2]], total: 1, from: 1, to: 1, links: [] },
                category_counts: { all: 1, laptop: 0, desktop: 0, monitor: 1, mobile: 0, peripheral: 0 },
            };
        }
        const rows = mode === 'huge' ? makeHugeDevices(1000) : WORST_CASE_DEVICES;
        return {
            ...props,
            devices: {
                ...(props.devices || {}),
                data: rows,
                total: mode === 'huge' ? 1284 : WORST_CASE_DEVICES.length,
                from: 1,
                to: rows.length,
            },
            category_counts: { all: 1284, laptop: 642, desktop: 218, monitor: 310, mobile: 94, peripheral: 20 },
        };
    }

    if (component === 'Admin/Users/Index') {
        if (mode === 'empty') {
            return {
                ...props,
                users: [],
                stats: { total_users: 0, active_users: 0, admins_count: 0, inactive_users: 0 },
            };
        }
        if (mode === 'one') {
            return {
                ...props,
                users: [WORST_CASE_USERS[0]],
                stats: { total_users: 1, active_users: 1, admins_count: 1, inactive_users: 0 },
            };
        }
        const rows = mode === 'huge' ? makeHugeUsers(1000) : WORST_CASE_USERS;
        return {
            ...props,
            users: rows,
            stats: {
                total_users: rows.length,
                active_users: rows.filter((u) => u.is_active).length,
                admins_count: rows.filter((u) => u.role === 'admin').length,
                inactive_users: rows.filter((u) => !u.is_active).length,
            },
        };
    }

    return props;
}
