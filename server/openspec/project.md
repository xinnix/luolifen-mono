# Project Context

## Purpose
The Luolifen Digital System is a comprehensive multi-platform application ecosystem for managing beauty and cosmetics business operations. It provides web admin interfaces, mobile apps for agencies/staff/users, and desktop tools for system management.

## Tech Stack
- **Backend Framework**: Midway.js v3.20.4 with Cool-Admin framework v8.x
- **Database**: MySQL with TypeORM and Redis caching
- **Authentication**: JWT-based with 2-hour access tokens and 15-day refresh tokens
- **Language**: TypeScript 5.8.2
- **Build Tool**: mwtsc (Midway TypeScript Compiler)
- **Package Manager**: pnpm
- **API Documentation**: Swagger integration via @midwayjs/swagger
- **File Upload**: @midwayjs/upload with 200MB file size limit
- **Payment Integration**: Custom WeChat Pay integration (@xinnix/wechatpay-node-v3)

## Project Conventions

### Code Style
- **TypeScript Configuration**: ES2018 target, CommonJS modules, experimental decorators enabled
- **ESLint**: Uses mwts (Midway TypeScript) configuration with relaxed rules
- **File Naming**: kebab-case for files, PascalCase for classes
- **Entity Pattern**: All entities extend BaseEntity with TypeORM decorators
- **Module Structure**: Each business domain follows standard config/entity/controller/service pattern

### Architecture Patterns
- **Modular Design**: Business domains organized as separate modules (base, dealer, goods, order, etc.)
- **Service Layer**: BaseService provides common CRUD operations, entity-specific services handle business logic
- **Controller Pattern**: Uses CoolController decorator for automatic CRUD endpoint generation
- **Database**: Soft delete enabled globally, multi-tenancy available but disabled by default
- **Caching**: File-based caching with Redis option available

### Testing Strategy
- **Framework**: Jest with ts-jest preset (limited use due to framework constraints)
- **Primary Testing**: Manual API testing with Apifox/ApiPost tools
- **Test Environment**: MySQL with test-specific configuration
- **Coverage**: Focus on integration testing rather than unit tests

### Git Workflow
- **Main Branch**: 8.x
- **Commit Style**: Short, descriptive messages (mix of Chinese and English)
- **Recent Focus**: Bug fixes and performance optimizations
- **Examples**: "fix bindadmin bug", "opti staffend code check func", "add global conf field"

## Domain Context

### Core Business Domains
- **User Management**: Account, roles, permissions with role-based access control
- **Product Management**: Goods, brands, inventory tracking with stock warnings
- **Order Management**: Point-based product exchange system with WeChat Pay integration
- **Dealer Management**: Agency relationships and hierarchical management
- **Staff Management**: Internal staff operations and permissions

### Key Business Features
- **Authentication System**: Dynamic menu generation with permission-based access
- **File Management**: Upload and storage with cloud storage options
- **Payment Processing**: WeChat Pay integration for order transactions
- **Inventory Management**: Real-time stock tracking and low-stock alerts
- **Multi-platform Support**: Web admin, mobile apps (agency/staff/user), desktop tools

## Important Constraints

### Technical Constraints
- **Node.js**: Requires >= 18.0.0
- **Database**: MySQL 5.7+ with utf8mb4 charset required
- **Framework Limitations**: Automated routing conflicts with Jest testing
- **File Upload**: 200MB limit with configurable file type whitelist

### Development Constraints
- **Database Synchronization**: Auto-sync enabled in development only
- **Security**: JWT secrets must be regenerated for production deployments
- **Testing**: Limited unit test support due to Cool-Admin's automated routing system

### Business Constraints
- **Multi-platform**: Must support web, mobile (iOS/Android), and desktop environments
- **Payment Integration**: WeChat Pay is primary payment method for Chinese market
- **Inventory Management**: Real-time stock tracking required for product exchanges

## External Dependencies
- **WeChat Pay**: Custom integration for payment processing
- **Redis**: Optional for enhanced caching performance
- **Cloud Storage**: Configurable for file uploads (local, cloud options)
- **PM2**: Process management for production deployments
